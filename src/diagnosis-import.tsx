import {useId,useRef,useState} from 'react'
import {dateLabel,type Meeting} from './domain'
import {SecondaryFields} from './portal-patterns'
import {diagnosisFields,diagnosisSample,parseDiagnosisPrefill,type DiagnosisKey,type DiagnosisPrefill} from './diagnosis-prefill'

export function DiagnosisImport({meetings,draft,apply}:{meetings:Meeting[];draft:Record<DiagnosisKey,string>;apply:(prefill:DiagnosisPrefill)=>void}){
 const id=useId(),reviewHeading=useRef<HTMLLegendElement>(null),trigger=useRef<HTMLButtonElement|null>(null)
 const [json,setJson]=useState(''),[meeting,setMeeting]=useState(''),[review,setReview]=useState<DiagnosisPrefill>()
 const [selected,setSelected]=useState<DiagnosisKey[]>([]),[error,setError]=useState('')
 const sources=meetings.filter(item=>item.state==='Realizada'&&item.summary.trim())
 function show(data:DiagnosisPrefill){
  setReview(data);setError('')
  setSelected(diagnosisFields.filter(([key])=>data.fields[key]&&!draft[key].trim()).map(([key])=>key))
  requestAnimationFrame(()=>reviewHeading.current?.focus())
 }
 function preview(){
  try{show(parseDiagnosisPrefill(json))}catch(error){setReview(undefined);setError((error as Error).message)}
 }
 return <SecondaryFields title="Aproveitar anotações"><div className="settings">
  {!!sources.length&&<div className="field">
   <label htmlFor={id+'-meeting'}>Reunião realizada desta negociação</label>
   <select id={id+'-meeting'} value={meeting} onChange={event=>{setMeeting(event.target.value);setReview(undefined);setError('')}}>
    <option value="">Escolha uma reunião</option>
    {sources.map(item=><option key={item.id} value={item.id}>{dateLabel(item.date)} · {item.participants||item.summary.slice(0,60)}</option>)}
   </select>
   <button type="button" className="button" disabled={!meeting} onClick={event=>{
    trigger.current=event.currentTarget
    const item=sources.find(item=>item.id===meeting)
    if(item)show({source:'Reunião de '+dateLabel(item.date)+(item.participants?' · '+item.participants:''),fields:{summary:item.summary}})
   }}>Prévia do resumo da reunião</button>
  </div>}
  <div className="field">
   <label htmlFor={id+'-json'}>Anotações em JSON</label>
   <textarea id={id+'-json'} rows={5} value={json} onChange={event=>{setJson(event.target.value);setReview(undefined);setError('')}} spellCheck={false}/>
  </div>
  <div className="actions">
   <button type="button" className="button" onClick={()=>{setJson(diagnosisSample);setReview(undefined);setError('')}}>Inserir modelo fictício</button>
   <button type="button" className="button" onClick={event=>{trigger.current=event.currentTarget;preview()}} disabled={!json.trim()}>Conferir anotações</button>
  </div>
  {error&&<p role="alert">{error}</p>}
  {review&&<fieldset className="panel settings">
   <legend ref={reviewHeading} tabIndex={-1}>Campos para aproveitar</legend>
   <p>Fonte informada: {review.source}</p>
   {diagnosisFields.filter(([key])=>review.fields[key]).map(([key,label])=><div key={key}>
    <label className="checkline"><input type="checkbox" checked={selected.includes(key)} onChange={event=>setSelected(previous=>event.target.checked?[...previous,key]:previous.filter(item=>item!==key))}/>
     {label}{draft[key].trim()?' · substituir texto atual':''}
    </label>
    {draft[key].trim()&&<p><strong>Atual:</strong> {draft[key]}</p>}
    <p><strong>Sugerido:</strong> {review.fields[key]}</p>
   </div>)}
   <button type="button" className="button" disabled={!selected.length} onClick={event=>{
    if(event.currentTarget.form)event.currentTarget.form.dataset.edited='true'
    apply({source:review.source,fields:Object.fromEntries(selected.map(key=>[key,review.fields[key]]))})
    setReview(undefined)
    trigger.current?.focus()
   }}>Aplicar à edição</button>
  </fieldset>}
 </div></SecondaryFields>
}
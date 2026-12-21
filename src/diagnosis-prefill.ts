const object=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value)

export const diagnosisFields=[
 ['summary','Resumo do diagnóstico'],
 ['needs','Necessidades identificadas'],
 ['solutions','Soluções a avaliar'],
] as const

export type DiagnosisKey=typeof diagnosisFields[number][0]
export type DiagnosisPrefill={source:string;fields:Partial<Record<DiagnosisKey,string>>}

export function parseDiagnosisPrefill(text:string):DiagnosisPrefill{
 if(new TextEncoder().encode(text).length>20_000)throw Error('Use um JSON de até 20 KB.')
 let payload:unknown
 try{payload=JSON.parse(text.replace(/^\uFEFF/,''))}catch{throw Error('JSON inválido. Confira aspas, vírgulas e chaves.')}
 if(!object(payload)||payload.version!==1||
  Object.keys(payload).some(key=>!['version','source',...diagnosisFields.map(([id])=>id)].includes(key))){
  throw Error('Use o modelo com version: 1. Somente fonte, resumo, necessidades e soluções são aceitos.')
 }
 const source=typeof payload.source==='string'?payload.source.trim():''
 if(!source||source.length>300)throw Error('Identifique a fonte das anotações em até 300 caracteres.')
 const fields:DiagnosisPrefill['fields']={}
 for(const [id,label] of diagnosisFields){
  if(!(id in payload))continue
  const value=payload[id]
  if(typeof value!=='string'||value.length>5000)throw Error(label+' deve ser um texto de até 5.000 caracteres.')
  if(value.trim())fields[id]=value.trim()
 }
 if(!Object.keys(fields).length)throw Error('Preencha ao menos um campo do diagnóstico.')
 return {source,fields}
}

export const diagnosisSample=JSON.stringify({
 version:1,source:'Entrevista fictícia da equipe comercial',
 summary:'Relato fictício sobre o agendamento por telefone.',
 needs:'Confirmar o volume de remarcações.',
},null,2)
export function diagnosisSourceMap(value:unknown):Partial<Record<DiagnosisKey,string>>{
 if(!object(value))return {}
 return Object.fromEntries(diagnosisFields.flatMap(([key])=>typeof value[key]==='string'&&value[key]?[ [key,value[key]] ]:[]))
}
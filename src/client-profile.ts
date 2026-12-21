// Commercial profile of a lead. Empty means "not identified": legacy records are never classified automatically.
export const clientKinds=[['company','Empresa ou estabelecimento'],['professional','Profissional autônomo ou liberal'],['person','Pessoa física'],['institution','Instituição ou organização']] as const
export const legalForms=[['pj','Pessoa jurídica (CNPJ)'],['pf','Pessoa física ou não formalizado']] as const
export type ClientKind=typeof clientKinds[number][0]|''
type Profile=Record<string,unknown>

const terms={
 '':{name:'Nome da empresa',contact:'Responsável pelo estabelecimento',site:'Sede física',hasSite:'Tem sede física',noSite:'Sem sede física'},
 company:{name:'Nome fantasia',contact:'Responsável comercial',site:'Estabelecimento próprio',hasSite:'Tem estabelecimento próprio',noSite:'Sem estabelecimento próprio'},
 professional:{name:'Nome profissional ou marca',contact:'Nome do profissional',site:'Local próprio de atendimento',hasSite:'Tem local próprio',noSite:'Sem local próprio'},
 person:{name:'Nome',contact:'Contato principal',site:'Local físico relevante',hasSite:'Tem local físico relevante',noSite:'Sem local físico relevante'},
 institution:{name:'Nome da instituição',contact:'Responsável na instituição',site:'Sede física',hasSite:'Tem sede física',noSite:'Sem sede física'},
} as const
export function clientTerms(kind:unknown){return terms[(typeof kind==='string'&&kind in terms?kind:'') as ClientKind]}

const text=(profile:Profile,key:string)=>typeof profile[key]==='string'?(profile[key] as string).trim():''
// Which optional fields the form shows. Hiding a field never clears its value.
export function visibleFields(profile:Profile){
 const kind=text(profile,'client_kind'),verification=text(profile,'verification_code'),action=Boolean(text(profile,'next_action_id')||text(profile,'next'))
 return {
  contactInfo:text(profile,'contact_same')!=='true',
  cnpj:text(profile,'legal_form')==='pj'&&(!text(profile,'country')||text(profile,'country')==='BR'),
  cuit:text(profile,'country')==='AR',
  legalName:text(profile,'legal_form')==='pj',
  registry:kind==='professional',
  serviceArea:text(profile,'site_type')==='none',
  criteria:verification==='partial'||verification==='checked',
  evidence:verification==='checked'?'Evidências da conferência':verification==='partial'?'Evidências e pendências':verification==='pending'?'Motivo da pendência':'',
  nextDetails:action,
  otherAction:text(profile,'next_action_id')==='other',
  noDueReason:action&&!text(profile,'due'),
  // Free next-action text written by meetings and follow-ups, without an action type.
  freeNext:Boolean(text(profile,'next'))&&!text(profile,'next_action_id'),
 }
}

export function normalizeCuit(value:string){
 return value.replace(/[\s-]/g,'')
}

export function validCuit(value:string){
 return /^[0-9]{11}$/.test(normalizeCuit(value))
}

// CNPJ, numeric or the alphanumeric format adopted in 2026: 12 characters [0-9A-Z] and 2 numeric check digits.
// Each character is worth its ASCII code minus 48, so digits keep their usual value.
export function validCnpj(value:string){
 const v=value.toUpperCase().replace(/[.\-/\s]/g,'')
 if(!/^[0-9A-Z]{12}[0-9]{2}$/.test(v)||/^(\d)\1{13}$/.test(v))return false
 const digit=(size:number)=>{let sum=0;for(let i=0;i<size;i++)sum+=(v.charCodeAt(i)-48)*[6,5,4,3,2,9,8,7,6,5,4,3,2][i+13-size];const r=sum%11;return r<2?0:11-r}
 return digit(12)===Number(v[12])&&digit(13)===Number(v[13])
}

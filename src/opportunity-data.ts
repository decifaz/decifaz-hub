import type {SupabaseClient} from '@supabase/supabase-js'
import type {PilotLead} from './pilot-journey'
import type {SharedActivity} from './shared-operational'
export const opportunityStages={identified:'Oportunidade identificada',prospecting:'Prospecção',contact:'Contato iniciado',qualification:'Qualificação comercial',diagnosis_scheduled:'Diagnóstico agendado',diagnosis_done:'Diagnóstico realizado',proposal_draft:'Elaboração da proposta',proposal_sent:'Proposta enviada',negotiation:'Negociação',contracting:'Formalização contratual',closed:'Contratação concluída'}
export const opportunityStatuses={active:'Em andamento',waiting:'Aguardando retorno',paused:'Retomar futuramente',no_interest:'Sem interesse',no_fit:'Sem aderência',cancelled:'Cancelada',won:'Fechado',legacy_won:'Ganho registrado no modelo anterior',legacy_lost:'Perdido registrado no modelo anterior'}
export type Opportunity={potential_setup?:number|null;potential_monthly?:number|null;potential_currency?:string|null;id:string;lead_id:string;title:string;stage:keyof typeof opportunityStages;status:keyof typeof opportunityStatuses;owner_id:string|null;owner_legacy:string;solution_ids:string[];validated_solution_ids?:string[];reason:string;resume_on:string|null;previous_id:string|null;primary_activity_id:string|null;revision:number;legacy:boolean;legacy_stage:string|null;company_name?:string;next_action?:string;due_on?:string}
export type OpportunityDetail={opportunity:Opportunity;company:PilotLead;diagnosis:{record:Record<string,unknown>;scores:(number|null)[];completed:boolean}|null;activities:SharedActivity[]}
export type OpportunityEvent={id:number;kind:string;reference_id:string|null;actor_id:string|null;occurred_at:string;description:string;payload:Record<string,unknown>}
export async function opportunityRequest(client:SupabaseClient,name:string,args:Record<string,unknown>){const r=await client.rpc(name,args);if(r.error)throw r.error;return r.data}
export const closedOpportunity=(o:Opportunity)=>['won','legacy_won'].includes(o.status)
export const stoppedOpportunity=(o:Opportunity)=>['paused','no_interest','no_fit','cancelled','legacy_lost'].includes(o.status)

export const opportunityInteractionOutcomes=[
 ['contact','Contato realizado'],['information','Informação recebida'],['waiting','Aguardando resposta'],
 ['interest','Interesse comercial informado'],['agreement','Concordância comercial informada'],
 ['meeting','Resultado de reunião'],['no_interest','Desinteresse informado'],
] as const

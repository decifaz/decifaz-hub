begin;

-- One guarded implementation. Keep the established boolean RPC contract.
CREATE FUNCTION hub_private.save_proposal_checked(w uuid, l uuid, p uuid, s uuid, v integer, m uuid, body jsonb, decision text, occurred date, evidence text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare curr public.hub_proposals%rowtype;
 actual_stage text;
 desired_stage text;
 actor uuid := auth.uid();
begin
 if not public.hub_can(w,'commercial',true) then raise exception 'PROPOSAL_ACCESS' using errcode='PZ001'; end if;

 if actor is null or not exists(select 1 from public.hub_members where workspace_id=w and user_id=actor) then raise exception 'PROPOSAL_ACCESS' using errcode='PZ001'; end if;
 select stage into actual_stage from public.hub_leads where workspace_id=w and id=l for update;
 if not found then raise exception 'PROPOSAL_COMPANY' using errcode='PZ002'; end if;
 select * into curr from public.hub_proposals where workspace_id=w and lead_id=l and series_id=s order by version desc limit 1;

 if decision='Aceita' and not public.hub_can(w,'admin',true) then raise exception 'PROPOSAL_ACCEPTANCE_PERMISSION' using errcode='PZ003'; end if;
 if decision is null and body is not null and not public.hub_can(w,'admin',true) then
  if body ?| array['setup','monthly','terms','currency'] then raise exception 'PROPOSAL_PRICE_PERMISSION' using errcode='PZ004'; end if;
  body:=body || case when curr.id is null then '{"setup":0,"monthly":0,"terms":""}'::jsonb
   else jsonb_build_object('setup',curr.record->'setup','monthly',curr.record->'monthly','terms',curr.record->'terms','currency',coalesce(curr.record->'currency','"BRL"'::jsonb)) end;
 end if;
 if decision is null then
  if body is null or jsonb_typeof(body) <> 'object'
     or nullif(btrim(body->>'title'),'') is null or nullif(btrim(body->>'scope'),'') is null
     or (body->>'validity')::date is null or coalesce((body->>'setup')::numeric,-1) not between 0 and 999999999.99
     or coalesce((body->>'monthly')::numeric,-1) not between 0 and 999999999.99
     or coalesce(jsonb_typeof(body->'services'),'') <> 'array'
     or coalesce(nullif(body->>'currency',''),'BRL') not in ('BRL','ARS') then raise exception 'PROPOSAL_FIELDS' using errcode='PZ005'; end if;
  if m is not null and not exists(select 1 from public.hub_meetings where workspace_id=w and lead_id=l and id=m and state='Realizada') then raise exception 'PROPOSAL_MEETING' using errcode='PZ006'; end if;
  body := jsonb_build_object('title',btrim(body->>'title'),'scope',btrim(body->>'scope'),'validity',body->'validity',
      'setup',round((body->>'setup')::numeric,2),'monthly',round((body->>'monthly')::numeric,2),'services',body->'services',
      'terms',coalesce(body->>'terms',''),'currency',coalesce(nullif(body->>'currency',''),
      (select case when x.profile->>'country'='AR' then 'ARS' else 'BRL' end from public.hub_leads x where x.workspace_id=w and x.id=l)),'events','[]'::jsonb);
  if curr.id=p then
   if curr.status<>'Rascunho' or v is distinct from curr.version then raise exception 'PROPOSAL_VERSION' using errcode='PZ007'; end if;
   update public.hub_proposals set record=body, meeting_id=m where workspace_id=w and id=p;
  else
   if v is distinct from coalesce(curr.version,0)+1 or (curr.status='Aceita' and nullif(current_setting('hub.opportunity',true),'') is null) or (curr.id is null and p is distinct from s) then raise exception 'PROPOSAL_VERSION' using errcode='PZ007'; end if;
   update public.hub_proposals set status='Substituída' where workspace_id=w and id=curr.id and status in ('Rascunho','Enviada','Negociação');
   insert into public.hub_proposals(workspace_id,lead_id,id,series_id,version,meeting_id,record) values(w,l,p,s,v,m,body);
  end if;
  return true;
 end if;
 if p is null or curr.id is distinct from p then raise exception 'PROPOSAL_VERSION' using errcode='PZ007'; end if;
 if occurred is null or occurred>(now() at time zone 'America/Fortaleza')::date
    or occurred<coalesce((curr.record->>'decisionAt')::date,occurred) then raise exception 'PROPOSAL_DATE' using errcode='PZ008'; end if;
 if nullif(btrim(evidence),'') is null then raise exception 'PROPOSAL_EVIDENCE' using errcode='PZ009'; end if;
 if not ((curr.status='Rascunho' and decision='Enviada') or
            (curr.status='Enviada' and decision in ('Negociação','Aceita','Recusada','Expirada')) or
            (curr.status='Negociação' and decision in ('Aceita','Recusada','Expirada'))) then raise exception 'PROPOSAL_TRANSITION' using errcode='PZ010'; end if;
 if decision='Aceita' and nullif(current_setting('hub.opportunity',true),'') is null and actual_stage in ('Perdido','Arquivado') then raise exception 'PROPOSAL_TRANSITION' using errcode='PZ010'; end if;
 body := curr.record || jsonb_build_object('decisionAt',occurred,'decisionNote',btrim(evidence),
  'events',(curr.record->'events') || jsonb_build_array(jsonb_build_object('status',decision,'date',occurred,'note',btrim(evidence))));
 if decision='Enviada' then body := body || jsonb_build_object('sentAt',occurred); end if;
 update public.hub_proposals set status=decision, record=body where workspace_id=w and id=p;
 desired_stage := case decision when 'Enviada' then 'Proposta enviada' when 'Negociação' then 'Negociação' when 'Aceita' then 'Ganho' end;
 if array_position(array['Identificado','Em pesquisa','Qualificado','Contato planejado','Abordado','Reunião marcada','Diagnóstico realizado','Proposta enviada','Negociação','Ganho','Perdido','Arquivado'],actual_stage)
  < array_position(array['Identificado','Em pesquisa','Qualificado','Contato planejado','Abordado','Reunião marcada','Diagnóstico realizado','Proposta enviada','Negociação','Ganho','Perdido','Arquivado'],desired_stage) then
  update public.hub_leads set stage=desired_stage where workspace_id=w and id=l;
 end if;
 insert into public.hub_interactions(workspace_id,lead_id,author_id,body)
  values(w,l,actor,format('Proposta · %s · v%s · %s · %s',curr.record->>'title',curr.version,decision,btrim(evidence)));
 return true;
end;
$function$;

create or replace function hub_private.save_proposal(w uuid,l uuid,p uuid,s uuid,v integer,m uuid,body jsonb,decision text,occurred date,evidence text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 return hub_private.save_proposal_checked(w,l,p,s,v,m,body,decision,occurred,evidence);
exception when sqlstate 'PZ001' or sqlstate 'PZ002' or sqlstate 'PZ003' or sqlstate 'PZ004' or sqlstate 'PZ005' or sqlstate 'PZ006' or sqlstate 'PZ007' or sqlstate 'PZ008' or sqlstate 'PZ009' or sqlstate 'PZ010' then
 return false;
end;
$$;

create function public.hub_save_proposal_checked(w uuid,l uuid,p uuid,s uuid,v integer,m uuid,body jsonb,decision text,occurred date,evidence text)
returns boolean language sql security invoker set search_path='' as $$
 select hub_private.save_proposal_checked(w,l,p,s,v,m,body,decision,occurred,evidence);
$$;
revoke all on function hub_private.save_proposal_checked(uuid,uuid,uuid,uuid,integer,uuid,jsonb,text,date,text),public.hub_save_proposal_checked(uuid,uuid,uuid,uuid,integer,uuid,jsonb,text,date,text) from public,anon,authenticated;
grant execute on function hub_private.save_proposal_checked(uuid,uuid,uuid,uuid,integer,uuid,jsonb,text,date,text),public.hub_save_proposal_checked(uuid,uuid,uuid,uuid,integer,uuid,jsonb,text,date,text) to authenticated;

-- The opportunity command retains its existing validation, locks and receipts;
-- only the call to the proposal operation switches to the precise contract.
do $$declare definition text;begin
 definition:=pg_get_functiondef('public.hub_opportunity_command(uuid,uuid,bigint,uuid,text,jsonb)'::regprocedure);
 if strpos(definition,'public.hub_save_proposal(w,op.lead_id,')=0 then raise exception 'Expected proposal command definition';end if;
 execute replace(definition,'public.hub_save_proposal(w,op.lead_id,','hub_private.save_proposal_checked(w,op.lead_id,');
end$$;
notify pgrst,'reload schema';
commit;

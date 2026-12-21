begin;

create function hub_private.record_opportunity_interaction(
 p_workspace uuid,p_opportunity uuid,p_revision bigint,p_operation uuid,p_body jsonb
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  received hub_private.command_receipts;
  opportunity public.hub_opportunities;
  company uuid;
  interaction_date date;
  outcome text;
  label text;
  summary text;
  linked_meeting uuid;
  patch jsonb:='{}';
  request_payload jsonb;
  answer jsonb;
begin
  if actor is null or not public.hub_can(p_workspace,'commercial',true) then
    raise exception 'Acesso negado' using errcode='42501';
  end if;
  if p_opportunity is null or p_operation is null or p_revision is null
    or jsonb_typeof(p_body) is distinct from 'object' or length(p_body::text)>16000
    or exists(select 1 from jsonb_object_keys(p_body) as field where field not in ('outcome','occurred_on','summary','meeting_id','action')) then
    raise exception 'Interação inválida' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_workspace::text||p_operation::text,0));
  request_payload:=jsonb_build_object('o',p_opportunity,'revision',p_revision,'body',p_body);
  select * into received from hub_private.command_receipts
    where workspace_id=p_workspace and operation_id=p_operation;
  if found then
    if received.actor_id<>actor or received.kind<>'opportunity_interaction' or received.payload<>request_payload then
      raise exception 'Operação já utilizada' using errcode='22023';
    end if;
    return received.result;
  end if;

  select lead_id into company from public.hub_opportunities where workspace_id=p_workspace and id=p_opportunity;
  if not found then raise exception 'Negociação indisponível' using errcode='42501';end if;
  -- Same order as hub_save_opportunity, including when an activity already exists.
  perform 1 from public.hub_leads where workspace_id=p_workspace and id=company for update;
  select * into opportunity from public.hub_opportunities where workspace_id=p_workspace and id=p_opportunity for update;
  if not found then raise exception 'Negociação indisponível' using errcode='42501';end if;
  if p_revision is distinct from opportunity.revision then
    return jsonb_build_object('status','conflict','current',public.hub_opportunity_detail(p_workspace,p_opportunity));
  end if;
  if opportunity.status not in('active','waiting') then
    raise exception 'Retome a negociação antes de registrar um novo contato' using errcode='22023';
  end if;

  outcome:=p_body->>'outcome';
  label:=case outcome
    when 'contact' then 'Contato realizado'
    when 'information' then 'Informação recebida'
    when 'waiting' then 'Aguardando resposta'
    when 'interest' then 'Interesse comercial informado'
    when 'agreement' then 'Concordância comercial informada'
    when 'meeting' then 'Resultado de reunião'
    when 'no_interest' then 'Desinteresse informado'
  end;
  summary:=nullif(btrim(p_body->>'summary'),'');
  if label is null or jsonb_typeof(p_body->'summary') is distinct from 'string' or summary is null or length(summary)>2500
    or coalesce(p_body->>'occurred_on','') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'Informe resultado, data e resumo válidos' using errcode='22023';
  end if;
  interaction_date:=(p_body->>'occurred_on')::date;
  if interaction_date>(clock_timestamp() at time zone 'America/Fortaleza')::date then
    raise exception 'A data da interação não pode ser futura' using errcode='22023';
  end if;

  if outcome='meeting' then
    linked_meeting:=nullif(p_body->>'meeting_id','')::uuid;
    if not exists(select 1 from public.hub_meetings
      where workspace_id=p_workspace and lead_id=company and opportunity_id=p_opportunity and id=linked_meeting
        and state='Realizada' and meeting_on=interaction_date
        and (project_id is null or public.hub_can(p_workspace,'projects'))) then
      raise exception 'Escolha uma reunião realizada nesta negociação e data' using errcode='22023';
    end if;
    if exists(select 1 from public.hub_opportunity_events
      where workspace_id=p_workspace and opportunity_id=p_opportunity and kind='interaction' and reference_id=linked_meeting) then
      raise exception 'Já existe um resultado de interação para esta reunião' using errcode='22023';
    end if;
  elsif p_body?'meeting_id' then
    raise exception 'Vínculo de reunião inválido para o resultado' using errcode='22023';
  end if;

  if outcome='waiting' then patch:=jsonb_build_object('status','waiting');end if;
  if p_body?'action' then
    if jsonb_typeof(p_body->'action') is distinct from 'object'
      or exists(select 1 from jsonb_object_keys(p_body->'action') as field where field not in ('title','owner_id','due')) then
      raise exception 'Acompanhamento inválido' using errcode='22023';
    end if;
    patch:=patch||jsonb_build_object('action',p_body->'action');
  end if;

  -- Delegate revision, owner checks and activity creation to the installed command.
  -- Its receipt belongs to this interaction once both writes finish.
  answer:=public.hub_save_opportunity(p_workspace,p_opportunity,p_revision,p_operation,patch);
  if answer->>'status'<>'saved' then return answer;end if;
  insert into public.hub_opportunity_events(workspace_id,opportunity_id,actor_id,kind,reference_id,description,payload)
  values(p_workspace,p_opportunity,actor,'interaction',linked_meeting,label,
    jsonb_build_object('result',outcome,'summary',summary,'occurred_on',interaction_date));
  update hub_private.command_receipts
    set kind='opportunity_interaction',payload=request_payload
    where workspace_id=p_workspace and operation_id=p_operation;
  return answer;
end
$$;

create function public.hub_record_opportunity_interaction(w uuid,o uuid,expected_revision bigint,operation_id uuid,body jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select hub_private.record_opportunity_interaction(w,o,expected_revision,operation_id,body)
$$;

revoke all on function hub_private.record_opportunity_interaction(uuid,uuid,bigint,uuid,jsonb),
 public.hub_record_opportunity_interaction(uuid,uuid,bigint,uuid,jsonb) from public,anon,authenticated;
grant execute on function hub_private.record_opportunity_interaction(uuid,uuid,bigint,uuid,jsonb),
 public.hub_record_opportunity_interaction(uuid,uuid,bigint,uuid,jsonb) to authenticated;

commit;
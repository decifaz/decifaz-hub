begin;

create function hub_private.import_lead_fields(
 w uuid, operation_id uuid, body jsonb, initial_stage text,
 target uuid, expected_revision bigint, selected_fields text[]
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 receipt hub_private.command_receipts;
 actual public.hub_leads;
 selection text[];
 preview jsonb;
 payload jsonb;
 patch jsonb;
 profile_patch jsonb;
 answer jsonb;
begin
 if actor is null or not public.hub_can(w,'commercial',true) then
  raise exception 'Acesso negado' using errcode='42501';
 end if;
 if operation_id is null or target is null or expected_revision is null
  or coalesce(cardinality(selected_fields),0) not between 1 and 29
  or array_position(selected_fields,null) is not null then
  raise exception 'Selecione o cadastro, a revisão e os campos desejados' using errcode='22023';
 end if;

 select array_agg(distinct field order by field) into selection from unnest(selected_fields) as f(field);
 payload := jsonb_build_object('body',body,'stage',initial_stage,'decision','selective_update',
   'target',target,'revision',expected_revision,'selected_fields',selection);
 perform pg_advisory_xact_lock(hashtextextended(w::text||'csv-import',0));
 select * into receipt from hub_private.command_receipts r
 where r.workspace_id=w and r.operation_id=import_lead_fields.operation_id;
 if found then
  if receipt.actor_id<>actor or receipt.kind<>'import' or receipt.payload<>payload then
   raise exception 'Operação já concluída com outra seleção' using errcode='22023';
  end if;
  return receipt.result;
 end if;

 preview := public.hub_import_lead(w,operation_id,body,initial_stage);
 if preview->>'status'='invalid' then return preview; end if;
 if exists (
  select 1 from unnest(selection) as f(field)
  where not (field in ('name','segment','city','notes') and coalesce(jsonb_typeof(body->field)='string',false))
   and not coalesce(body->'profile' ? field,false)
 ) then
  raise exception 'Selecione apenas campos presentes na prévia' using errcode='22023';
 end if;
 if not exists (select 1 from jsonb_array_elements(preview->'matches') m where m->>'id'=target::text) then
  return jsonb_build_object('status','review','matches',preview->'matches',
    'errors',jsonb_build_array('As possíveis duplicidades mudaram. Confira a prévia antes de confirmar.'));
 end if;

 select * into actual from public.hub_leads l where l.workspace_id=w and l.id=target for update;
 if not found then return jsonb_build_object('status','review','matches','[]'::jsonb); end if;
 if expected_revision<>actual.revision then
  return jsonb_build_object('status','conflict','matches',preview->'matches',
   'errors',jsonb_build_array('O cadastro mudou em outra sessão. Escolha o cadastro e confira os campos novamente.'));
 end if;

 select coalesce(jsonb_object_agg(key,value),'{}') into patch
 from jsonb_each(body) where key in ('name','segment','city','notes') and key=any(selection);
 select coalesce(jsonb_object_agg(key,value),'{}') into profile_patch
 from jsonb_each(coalesce(body->'profile','{}')) where key=any(selection);
 if not patch ? 'name' then patch := patch||jsonb_build_object('name',actual.name); end if;
 begin
  perform public.hub_save_lead(w,target,expected_revision,patch||jsonb_build_object('profile',profile_patch));
 exception when invalid_parameter_value then
  return jsonb_build_object('status','error','errors',jsonb_build_array(sqlerrm));
 end;

 answer := jsonb_build_object('status','updated','lead_id',target,'applied_fields',selection);
 insert into hub_private.command_receipts values(w,operation_id,actor,'import',payload,answer);
 return answer;
end $$;

create function public.hub_import_lead_fields(
 w uuid, operation_id uuid, body jsonb, initial_stage text,
 target uuid, expected_revision bigint, selected_fields text[]
) returns jsonb language sql security invoker set search_path='' as $$
 select hub_private.import_lead_fields(w,operation_id,body,initial_stage,target,expected_revision,selected_fields);
$$;

revoke all on function hub_private.import_lead_fields(uuid,uuid,jsonb,text,uuid,bigint,text[]) from public,anon,authenticated;
revoke all on function public.hub_import_lead_fields(uuid,uuid,jsonb,text,uuid,bigint,text[]) from public,anon,authenticated;
grant execute on function hub_private.import_lead_fields(uuid,uuid,jsonb,text,uuid,bigint,text[]) to authenticated;
grant execute on function public.hub_import_lead_fields(uuid,uuid,jsonb,text,uuid,bigint,text[]) to authenticated;

notify pgrst,'reload schema';
commit;

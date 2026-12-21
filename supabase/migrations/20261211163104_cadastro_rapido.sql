begin;

create function hub_private.create_commercial_lead(p_workspace uuid,p_operation uuid,p_body jsonb,p_acknowledged uuid[])
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  duplicates jsonb;
begin
  if auth.uid() is null or not public.hub_can(p_workspace,'commercial',true) then
    raise exception 'Acesso negado' using errcode='42501';
  end if;
  if p_operation is null or jsonb_typeof(p_body) is distinct from 'object'
    or length(p_body::text)>40000 or nullif(btrim(p_body->>'name'),'') is null then
    raise exception 'Informe um cadastro válido' using errcode='22023';
  end if;

  -- Match and create share the workspace lock already used by imports.
  perform pg_advisory_xact_lock(hashtextextended(p_workspace::text||'csv-import',0));

  if exists(select 1 from hub_private.command_receipts
    where workspace_id=p_workspace and operation_id=p_operation) then
    return public.hub_save_commercial_lead(p_workspace,null,null,p_operation,p_body);
  end if;

  select jsonb_agg(to_jsonb(m) - 'revision' order by m.name,m.id) into duplicates
  from (
    select * from hub_private.import_matches(p_workspace,p_body || jsonb_build_object('city',coalesce(p_body->>'city','')))
    union
    select l.id,l.name,l.city,l.revision from public.hub_leads l
    where l.workspace_id=p_workspace
      and (coalesce(btrim(p_body->>'city'),'')='' or coalesce(btrim(l.city),'')='')
      and hub_private.crm_normalize(btrim(l.name))=hub_private.crm_normalize(btrim(p_body->>'name'))
  ) m
  where not (m.id = any(array_remove(coalesce(p_acknowledged,'{}'::uuid[]),null)));
  if duplicates is not null then
    return jsonb_build_object('status','review','matches',duplicates);
  end if;

  return public.hub_save_commercial_lead(p_workspace,null,null,p_operation,p_body);
end
$$;

create function public.hub_create_commercial_lead(w uuid,operation_id uuid,body jsonb,acknowledged uuid[] default '{}')
returns jsonb language sql security invoker set search_path='' as $$
  select hub_private.create_commercial_lead(w,operation_id,body,acknowledged)
$$;

revoke all on function hub_private.create_commercial_lead(uuid,uuid,jsonb,uuid[]),
  public.hub_create_commercial_lead(uuid,uuid,jsonb,uuid[]) from public,anon,authenticated;
grant execute on function hub_private.create_commercial_lead(uuid,uuid,jsonb,uuid[]),
  public.hub_create_commercial_lead(uuid,uuid,jsonb,uuid[]) to authenticated;

commit;
begin;

create table public.hub_project_regime_versions (
 workspace_id uuid not null,
 project_id uuid not null,
 service_name text not null default '' check(length(service_name)<=500),
 revision bigint not null check(revision>0),
 state text not null check(state in ('draft','approved')),
 regime text not null check(regime in ('personal','incentive','collaboration','company')),
 participant_ids uuid[] not null,
 terms text not null check(length(terms) between 1 and 4000),
 approval_reference text not null default '' check(length(approval_reference)<=500),
 actor_id uuid not null,
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(workspace_id,project_id,service_name,revision),
 foreign key(workspace_id,project_id) references public.hub_projects(workspace_id,proposal_id) on delete cascade
);

alter table public.hub_project_regime_versions enable row level security;
revoke all on public.hub_project_regime_versions from public,anon,authenticated;
grant select on public.hub_project_regime_versions to authenticated;
create policy hub_project_regime_read on public.hub_project_regime_versions
 for select to authenticated using(public.hub_can(workspace_id,'finance'));

create function hub_private.save_project_regime(
 w uuid,p uuid,scope_name text,expected_revision bigint,operation_id uuid,command text,body jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 actual public.hub_project_regime_versions;
 entry public.hub_project_regime_versions;
 project public.hub_projects;
 receipt hub_private.command_receipts;
 payload jsonb;
 response jsonb;
 members uuid[];
 kind text;
 notes text;
 reference text;
begin
 if actor is null or not public.hub_can(w,'admin',true) then
  raise exception 'Acesso negado' using errcode='42501';
 end if;
 if scope_name is null or length(scope_name)>500 or expected_revision is null or expected_revision<0
  or operation_id is null or command is null or command not in ('draft','approve') then
  raise exception 'Comando do regime inválido' using errcode='22023';
 end if;

 payload:=jsonb_build_object('project',p,'scope',scope_name,'revision',expected_revision,'command',command,'body',body);
 perform pg_advisory_xact_lock(hashtextextended(w::text||operation_id::text,0));
 select * into receipt from hub_private.command_receipts r
 where r.workspace_id=w and r.operation_id=save_project_regime.operation_id;
 if found then
  if receipt.actor_id<>actor or receipt.kind<>'project_regime' or receipt.payload<>payload then
   raise exception 'Operação já utilizada' using errcode='22023';
  end if;
  return receipt.result;
 end if;

 select * into project from public.hub_projects where workspace_id=w and proposal_id=p for update;
 if not found then raise exception 'Projeto indisponível' using errcode='42501'; end if;
 if scope_name<>'' and not (coalesce(project.approved->'services','[]') ? scope_name) then
  raise exception 'Escolha um serviço do escopo aprovado' using errcode='22023';
 end if;
 select * into actual from public.hub_project_regime_versions
 where workspace_id=w and project_id=p and service_name=scope_name order by revision desc limit 1;
 if expected_revision<>coalesce(actual.revision,0) then return jsonb_build_object('status','conflict'); end if;

 if command='approve' then
  if body is not null or actual.state is distinct from 'draft' or actual.approval_reference='' then
   raise exception 'Confira o rascunho e registre a referência da aprovação' using errcode='22023';
  end if;
  kind:=actual.regime;
  notes:=actual.terms;
  reference:=actual.approval_reference;
  members:=actual.participant_ids;
 else
  if jsonb_typeof(body) is distinct from 'object' or length(body::text)>12000
   or exists(select 1 from jsonb_object_keys(body) k where k not in ('regime','terms','reference','participants'))
   or jsonb_typeof(body->'terms') is distinct from 'string'
   or (body?'reference' and jsonb_typeof(body->'reference') is distinct from 'string')
   or jsonb_typeof(body->'participants') is distinct from 'array' then
    raise exception 'Confira os campos do regime' using errcode='22023';
  end if;
  kind:=body->>'regime';
  notes:=btrim(body->>'terms');
  reference:=btrim(coalesce(body->>'reference',''));
  if kind is null or kind not in ('personal','incentive','collaboration','company')
   or length(notes) not between 1 and 4000 or length(reference)>500
   or jsonb_array_length(body->'participants')>30 then
    raise exception 'Confira o regime, os participantes e as condições' using errcode='22023';
  end if;
  members:=array(select distinct value::uuid from jsonb_array_elements_text(body->'participants') order by 1);
 end if;

 perform 1 from public.hub_members member
 where member.workspace_id=w and member.user_id=any(members) order by member.user_id for share;
 if exists (select 1 from unnest(members) m(id)
    where not exists(select 1 from public.hub_members member
      where member.workspace_id=w and member.user_id=m.id and member.active)) then
  raise exception 'Selecione somente integrantes ativos deste espaço' using errcode='22023';
 end if;

 insert into public.hub_project_regime_versions
  (workspace_id,project_id,service_name,revision,state,regime,participant_ids,terms,approval_reference,actor_id)
 values(w,p,scope_name,expected_revision+1,case when command='approve' then 'approved' else 'draft' end,
  kind,members,notes,reference,actor) returning * into entry;
 response:=jsonb_build_object('status','saved','current',to_jsonb(entry));
 insert into hub_private.command_receipts values(w,operation_id,actor,'project_regime',payload,response);
 return response;
end $$;

create function public.hub_save_project_regime(
 w uuid,p uuid,scope_name text,expected_revision bigint,operation_id uuid,command text,body jsonb default null
) returns jsonb language sql security invoker set search_path='' as $$
 select hub_private.save_project_regime(w,p,scope_name,expected_revision,operation_id,command,body)
$$;

revoke all on function hub_private.save_project_regime(uuid,uuid,text,bigint,uuid,text,jsonb) from public,anon,authenticated;
revoke all on function public.hub_save_project_regime(uuid,uuid,text,bigint,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function hub_private.save_project_regime(uuid,uuid,text,bigint,uuid,text,jsonb) to authenticated;
grant execute on function public.hub_save_project_regime(uuid,uuid,text,bigint,uuid,text,jsonb) to authenticated;

notify pgrst,'reload schema';
commit;
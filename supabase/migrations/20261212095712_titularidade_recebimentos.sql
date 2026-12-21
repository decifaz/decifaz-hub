begin;

create table public.hub_receipt_ownership_versions (
 workspace_id uuid not null,
 proposal_id uuid not null,
 kind text not null,
 period date not null,
 receipt_id uuid not null,
 revision bigint not null check(revision>0),
 company_amount numeric(12,2) not null check(company_amount>=0),
 third_party_amount numeric(12,2) not null check(third_party_amount>=0),
 reference text not null check(length(reference) between 1 and 500),
 actor_id uuid not null,
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(workspace_id,proposal_id,kind,period,receipt_id,revision),
 foreign key(workspace_id,proposal_id,kind,period,receipt_id)
  references public.hub_receipts(workspace_id,proposal_id,kind,period,id) on delete cascade
);
alter table public.hub_receipt_ownership_versions enable row level security;
revoke all on public.hub_receipt_ownership_versions from public,anon,authenticated;
grant select on public.hub_receipt_ownership_versions to authenticated;
create policy hub_receipt_ownership_read on public.hub_receipt_ownership_versions
 for select to authenticated using(public.hub_can(workspace_id,'finance'));

create view public.hub_receipt_ownership_latest with (security_invoker=true) as
 select distinct on(workspace_id,proposal_id,kind,period,receipt_id) *
 from public.hub_receipt_ownership_versions
 order by workspace_id,proposal_id,kind,period,receipt_id,revision desc;

revoke all on public.hub_receipt_ownership_latest from public,anon,authenticated;
grant select on public.hub_receipt_ownership_latest to authenticated;

create function hub_private.save_receipt_ownership(
 w uuid,p uuid,k text,m date,i uuid,expected_revision bigint,operation_id uuid,
 company numeric,third_party numeric,reference text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 receipt public.hub_receipts;
 current_revision bigint;
 entry public.hub_receipt_ownership_versions;
 replay hub_private.command_receipts;
 payload jsonb;
 response jsonb;
begin
 if actor is null or not public.hub_can(w,'finance',true) then
  raise exception 'Acesso negado' using errcode='42501';
 end if;
 if operation_id is null or expected_revision is null or expected_revision<0 or
   nullif(btrim(reference),'') is null or length(btrim(reference))>500 or
   company is null or third_party is null or not company between 0 and 9999999999.99 or
   not third_party between 0 and 9999999999.99 or company<>round(company,2) or third_party<>round(third_party,2) then
  raise exception 'Informe valores válidos e referência da conferência' using errcode='22023';
 end if;
 payload:=jsonb_build_object('project',p,'kind',k,'period',m,'receipt',i,'revision',expected_revision,
  'company',company,'third_party',third_party,'reference',btrim(reference));
 perform pg_advisory_xact_lock(hashtextextended(w::text||operation_id::text,0));
 select * into replay from hub_private.command_receipts r
  where r.workspace_id=w and r.operation_id=save_receipt_ownership.operation_id;
 if found then
  if replay.actor_id<>actor or replay.kind<>'receipt_ownership' or replay.payload<>payload then
   raise exception 'Operação já utilizada' using errcode='22023';
  end if;
  return replay.result;
 end if;
 select * into receipt from public.hub_receipts
  where workspace_id=w and proposal_id=p and kind=k and period=m and id=i for update;
 if not found then raise exception 'Recebimento indisponível' using errcode='42501'; end if;
 if receipt.reversed_at is not null or company+third_party>receipt.amount then
  raise exception 'Confira o recebimento, os valores e a situação do estorno' using errcode='22023';
 end if;

 select max(revision) into current_revision from public.hub_receipt_ownership_versions
 where workspace_id=w and proposal_id=p and kind=k and period=m and receipt_id=i;
 if expected_revision<>coalesce(current_revision,0) then return jsonb_build_object('status','conflict'); end if;

 insert into public.hub_receipt_ownership_versions
  (workspace_id,proposal_id,kind,period,receipt_id,revision,company_amount,third_party_amount,reference,actor_id)
  values(w,p,k,m,i,expected_revision+1,company,third_party,btrim(reference),actor)
  returning * into entry;
 response:=jsonb_build_object('status','saved','current',to_jsonb(entry));
 insert into hub_private.command_receipts values(w,operation_id,actor,'receipt_ownership',payload,response);
 return response;
end $$;

create function public.hub_save_receipt_ownership(
 w uuid,p uuid,k text,m date,i uuid,expected_revision bigint,operation_id uuid,
 company numeric,third_party numeric,reference text
) returns jsonb language sql security invoker set search_path='' as $$
 select hub_private.save_receipt_ownership(w,p,k,m,i,expected_revision,operation_id,company,third_party,reference)
$$;
revoke all on function hub_private.save_receipt_ownership(uuid,uuid,text,date,uuid,bigint,uuid,numeric,numeric,text) from public,anon,authenticated;
revoke all on function public.hub_save_receipt_ownership(uuid,uuid,text,date,uuid,bigint,uuid,numeric,numeric,text) from public,anon,authenticated;
grant execute on function hub_private.save_receipt_ownership(uuid,uuid,text,date,uuid,bigint,uuid,numeric,numeric,text) to authenticated;
grant execute on function public.hub_save_receipt_ownership(uuid,uuid,text,date,uuid,bigint,uuid,numeric,numeric,text) to authenticated;

create trigger receipt_ownership_clock after insert on public.hub_receipt_ownership_versions
 for each row execute function hub_private.bump_workspace_version();

notify pgrst,'reload schema';
commit;
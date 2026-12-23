begin;
create table hub_private.opportunity_agreement_versions (
 workspace_id uuid not null,
 opportunity_id uuid not null,
 revision bigint not null check(revision>0),
 state text not null check(state in ('pending','draft','delegated','review','approved')),
 agreement jsonb not null default '{}',
 contract_review jsonb not null default '{}',
 command text not null,
 actor_id uuid not null,
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(workspace_id,opportunity_id,revision),
 foreign key(workspace_id,opportunity_id) references public.hub_opportunities(workspace_id,id) on delete cascade
);
alter table hub_private.opportunity_agreement_versions enable row level security;
revoke all on hub_private.opportunity_agreement_versions from public,anon,authenticated;

create function hub_private.opportunity_agreement(w uuid,o uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare current_row hub_private.opportunity_agreement_versions; approved_row hub_private.opportunity_agreement_versions;
 admin boolean:=public.hub_can(w,'admin',true); finance boolean:=public.hub_can(w,'finance');
 delegate boolean; result jsonb;
begin
 if auth.uid() is null or not public.hub_can(w,'commercial') or not exists (
  select 1 from public.hub_opportunities where workspace_id=w and id=o
 ) then raise exception 'Acesso negado' using errcode='42501'; end if;
 select * into current_row from hub_private.opportunity_agreement_versions
 where workspace_id=w and opportunity_id=o order by revision desc limit 1;
 delegate:=coalesce(current_row.agreement->>'delegate'=auth.uid()::text,false) and current_row.state='delegated';
 select * into approved_row from hub_private.opportunity_agreement_versions
 where workspace_id=w and opportunity_id=o and state='approved' order by revision desc limit 1;
 result:=jsonb_build_object('revision',coalesce(current_row.revision,0),'state',coalesce(current_row.state,'pending'),
 'admin',admin,'financial',finance,'delegate',coalesce(delegate,false),'can_request',public.hub_can(w,'commercial',true),
 'reviewers',coalesce((select jsonb_agg(m.user_id) from public.hub_members m where m.workspace_id=w and m.active and 'admin'=any(array[m.role]||m.extra_roles)),'[]'),'can_decide',admin and coalesce(current_row.contract_review->>'reviewer'=auth.uid()::text,false),'contract_review',case when admin or finance or current_row.contract_review->>'requested_by'=auth.uid()::text then coalesce(current_row.contract_review,'{}') else jsonb_build_object('status',current_row.contract_review->>'status','reviewer',current_row.contract_review->>'reviewer','due_on',current_row.contract_review->>'due_on') end,'has_approved',approved_row.revision is not null);
 if finance then
  result:=result||jsonb_build_object('agreement',coalesce(current_row.agreement,'{}'),
   'approved',approved_row.agreement,'history',coalesce((select jsonb_agg(to_jsonb(v) order by v.revision desc) from (
    select revision,state,command,actor_id,recorded_at,agreement,contract_review from hub_private.opportunity_agreement_versions
    where workspace_id=w and opportunity_id=o order by revision desc limit 50
   ) v),'[]'));
 elsif delegate then
  result:=result||jsonb_build_object('agreement',jsonb_build_object('participants',current_row.agreement->'participants',
   'allocations',current_row.agreement->'allocations','currency',current_row.agreement->>'currency','team_amount',case when current_row.agreement->>'amount' is not null then round((current_row.agreement->>'amount')::numeric*(10000-(current_row.agreement->>'company')::integer)/10000,2) end));
 end if;
 return result;
end $$;

create function hub_private.validate_agreement_members(w uuid, ids uuid[]) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.hub_members where workspace_id=w and user_id=any(ids) order by user_id for share;
 if exists (select 1 from unnest(ids) chosen(id) where not exists(select 1 from public.hub_members m where m.workspace_id=w and m.user_id=chosen.id and m.active)) then
  raise exception 'Escolha integrantes ativos do espaço' using errcode='22023';
 end if;
end $$;

create function hub_private.validate_agreement_split(parts jsonb, allowed uuid[], team integer, complete boolean) returns void
language plpgsql set search_path='' as $$
declare item jsonb; total integer:=0; ids uuid[]:='{}'; person uuid; share integer;
begin
 if jsonb_typeof(parts) is distinct from 'array' or jsonb_array_length(parts)>30 then
  raise exception 'Confira os participantes e sua divisão' using errcode='22023'; end if;
 for item in select value from jsonb_array_elements(parts) loop
  if jsonb_typeof(item) is distinct from 'object' or exists(select 1 from jsonb_object_keys(item) k where k not in ('id','share'))
   or jsonb_typeof(item->'share') is distinct from 'number' or (item->>'share') !~ '^[0-9]+$' then
   raise exception 'Percentual inválido' using errcode='22023'; end if;
  person:=(item->>'id')::uuid; share:=(item->>'share')::integer;
  if person is null or person=any(ids) or not(person=any(allowed)) or share not between 0 and 10000 then
   raise exception 'Confira participantes e percentuais' using errcode='22023'; end if;
  ids:=array_append(ids,person); total:=total+share;
 end loop;
 if total>10000 or (complete and team>0 and total<>10000) or (team=0 and total<>0) then
  raise exception 'A divisão da parcela técnica precisa somar 100%%' using errcode='22023'; end if;
end $$;

create function hub_private.save_opportunity_agreement(w uuid,o uuid,expected_revision bigint,operation_id uuid,command text,body jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); admin boolean:=public.hub_can(w,'admin',true); actual hub_private.opportunity_agreement_versions;
 receipt hub_private.command_receipts; payload jsonb; result jsonb; agreement jsonb; review jsonb; state text;
 participants uuid[]; delegate uuid; reviewer uuid; team integer; company integer; reference text; document_path text; document_label text;
begin
 perform 1 from public.hub_members where workspace_id=w and user_id=actor and active for share;
 admin:=public.hub_can(w,'admin',true);
 if actor is null or not public.hub_can(w,'commercial') then raise exception 'Acesso negado' using errcode='42501'; end if;
 if operation_id is null or expected_revision is null or expected_revision<0 or command is null or command not in ('save','delegate','submit_split','approve','request_contract','decide_contract')
  or jsonb_typeof(body) is distinct from 'object' or length(body::text)>16000 then
  raise exception 'Confira o comando' using errcode='22023'; end if;
 payload:=jsonb_build_object('opportunity',o,'revision',expected_revision,'command',command,'body',body);
 perform pg_advisory_xact_lock(hashtextextended(w::text||operation_id::text,0));
 select * into receipt from hub_private.command_receipts r where r.workspace_id=w and r.operation_id=save_opportunity_agreement.operation_id;
 if found then
  if receipt.actor_id<>actor or receipt.kind<>'opportunity_agreement' or receipt.payload<>payload then raise exception 'Operação já utilizada' using errcode='22023'; end if;
  return hub_private.opportunity_agreement(w,o);
 end if;
 perform 1 from public.hub_opportunities where workspace_id=w and id=o for update;
 if not found then raise exception 'Acesso negado' using errcode='42501'; end if;
 select * into actual from hub_private.opportunity_agreement_versions where workspace_id=w and opportunity_id=o order by revision desc limit 1;
 if expected_revision<>coalesce(actual.revision,0) then return jsonb_build_object('conflict',true); end if;
 agreement:=coalesce(actual.agreement,'{}'); review:=coalesce(actual.contract_review,'{}'); state:=coalesce(actual.state,'pending');
 if command in ('save','delegate','approve','decide_contract') and not admin then raise exception 'Acesso negado' using errcode='42501'; end if;
 if command in ('save','delegate') then
  if exists(select 1 from jsonb_object_keys(body) k where k not in ('base','currency','amount','company','participants','allocations','delegate','terms','reference','review_on'))
   or jsonb_typeof(body->'terms') is distinct from 'string' or jsonb_typeof(body->'reference') is distinct from 'string'
   or jsonb_typeof(body->'delegate') is distinct from 'string' or jsonb_typeof(body->'review_on') is distinct from 'string'
   or coalesce(body->>'base','') not in ('gross','net','custom') or coalesce(body->>'currency','') not in ('BRL','ARS')
   or jsonb_typeof(body->'company') is distinct from 'number' or (body->>'company') !~ '^[0-9]+$'
   or jsonb_typeof(body->'participants') is distinct from 'array' or jsonb_array_length(body->'participants')>30
   or length(coalesce(body->>'terms',''))>4000 or length(coalesce(body->>'reference',''))>500 then
   raise exception 'Confira base, moeda, percentuais e participantes' using errcode='22023'; end if;
  company:=(body->>'company')::integer; team:=10000-company;
  if company not between 0 and 10000 or (body->>'amount' is not null and
    (jsonb_typeof(body->'amount') is distinct from 'number' or (body->>'amount')::numeric not between 0 and 1000000000
    or round((body->>'amount')::numeric,2)<>(body->>'amount')::numeric)) then raise exception 'Confira o valor e percentual' using errcode='22023'; end if;
  if body->>'base' in ('net','custom') and btrim(coalesce(body->>'terms',''))='' then raise exception 'Descreva a base e os custos elegíveis' using errcode='22023'; end if;
  if nullif(body->>'review_on','') is not null then perform (body->>'review_on')::date; end if;
  participants:=array(select distinct value::uuid from jsonb_array_elements_text(body->'participants') order by 1);
  delegate:=nullif(body->>'delegate','')::uuid;
  if team>0 and cardinality(participants)=0 then raise exception 'Selecione integrantes da equipe técnica' using errcode='22023';end if;
  if command='delegate' and (delegate is null or team=0 or not(delegate=any(participants))) then raise exception 'Escolha um responsável técnico da equipe' using errcode='22023';end if;
  perform hub_private.validate_agreement_members(w,participants||array_remove(array[delegate],null));
  perform hub_private.validate_agreement_split(body->'allocations',participants,team,false);
  agreement:=body; state:=case when command='delegate' then 'delegated' else 'draft' end;
 elsif command='submit_split' then
  if actual.state is distinct from 'delegated' or agreement->>'delegate' is distinct from actor::text then raise exception 'Acesso negado' using errcode='42501'; end if;
  if exists(select 1 from jsonb_object_keys(body) k where k<>'allocations') then raise exception 'Somente a divisão técnica pode ser enviada' using errcode='22023';end if;
  participants:=array(select value::uuid from jsonb_array_elements_text(agreement->'participants'));
  perform hub_private.validate_agreement_members(w,participants);
  perform hub_private.validate_agreement_split(body->'allocations',participants,10000-(agreement->>'company')::integer,true);
  agreement:=jsonb_set(agreement,'{allocations}',body->'allocations'); state:='review';
 elsif command='approve' then
  if actual.state not in ('draft','review') or actual.revision is null or exists(select 1 from jsonb_object_keys(body) k where k<>'reference')
   or jsonb_typeof(body->'reference') is distinct from 'string' or btrim(coalesce(body->>'reference',''))='' or length(body->>'reference')>500 then
   raise exception 'Confira a divisão e informe a referência da aprovação' using errcode='22023'; end if;
  participants:=array(select value::uuid from jsonb_array_elements_text(agreement->'participants'));
  perform hub_private.validate_agreement_members(w,participants);
  perform hub_private.validate_agreement_split(agreement->'allocations',participants,10000-(agreement->>'company')::integer,true);
  agreement:=jsonb_set(agreement,'{reference}',to_jsonb(btrim(body->>'reference')));state:='approved';
 elsif command='request_contract' then
  if not public.hub_can(w,'commercial',true) then raise exception 'Acesso negado' using errcode='42501';end if;
  reviewer:=nullif(body->>'reviewer','')::uuid; reference:=btrim(coalesce(body->>'reference',''));
  if reviewer is null or reference='' or length(reference)>500 or exists(select 1 from jsonb_object_keys(body) k where k not in ('reviewer','reference','due_on','document_path','document_label'))
   or not exists(select 1 from public.hub_members m where m.workspace_id=w and m.user_id=reviewer and m.active and 'admin'=any(array[m.role]||m.extra_roles)) then
   raise exception 'Escolha um sócio administrador e identifique o documento a revisar' using errcode='22023';end if;
  perform hub_private.validate_agreement_members(w,array[reviewer]);
  if nullif(body->>'due_on','') is not null then perform (body->>'due_on')::date;end if;
  document_path:=nullif(body->>'document_path','');document_label:=nullif(btrim(body->>'document_label'),'');
  if document_path is not null and (
   document_label is null or length(document_label)>250 or document_path !~ '^[0-9a-f-]{36}/contract-review/[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$'
   or split_part(document_path,'/',1)<>w::text or split_part(document_path,'/',3)<>o::text
   or not exists(select 1 from storage.objects obj where obj.bucket_id='hub-private-documents' and obj.name=document_path
    and obj.owner_id=actor::text and obj.metadata->>'mimetype'='application/pdf'
    and (obj.metadata->>'size')::bigint between 1 and 10485760)
  ) then raise exception 'Confira o PDF privado do contrato' using errcode='22023';end if;
  review:=jsonb_build_object('status','requested','reviewer',reviewer,'reference',reference,'due_on',body->>'due_on','requested_by',actor,
   'document_path',document_path,'document_label',document_label);
 else
  if review->>'status' is distinct from 'requested' or review->>'reviewer' is distinct from actor::text
   or coalesce(body->>'decision','') not in ('approved','changes') or btrim(coalesce(body->>'note',''))='' or length(body->>'note')>1000
   or exists(select 1 from jsonb_object_keys(body) k where k not in ('decision','note')) then
   raise exception 'Somente o sócio indicado pode revisar esta solicitação; registre a decisão' using errcode='22023';end if;
  review:=review||jsonb_build_object('status',body->>'decision','note',btrim(body->>'note'),'decided_by',actor,'decided_at',clock_timestamp());
 end if;
 insert into hub_private.opportunity_agreement_versions(workspace_id,opportunity_id,revision,state,agreement,contract_review,command,actor_id)
 values(w,o,expected_revision+1,state,agreement,review,command,actor);
 insert into hub_private.command_receipts values(w,operation_id,actor,'opportunity_agreement',payload,'{}');
 result:=hub_private.opportunity_agreement(w,o);
 return result;
end $$;

create function public.hub_opportunity_agreement(w uuid,o uuid) returns jsonb
language sql security invoker set search_path='' as $$select hub_private.opportunity_agreement(w,o)$$;
create function public.hub_save_opportunity_agreement(w uuid,o uuid,expected_revision bigint,operation_id uuid,command text,body jsonb) returns jsonb
language sql security invoker set search_path='' as $$select hub_private.save_opportunity_agreement(w,o,expected_revision,operation_id,command,body)$$;
revoke all on function hub_private.opportunity_agreement(uuid,uuid),hub_private.save_opportunity_agreement(uuid,uuid,bigint,uuid,text,jsonb),hub_private.validate_agreement_members(uuid,uuid[]),hub_private.validate_agreement_split(jsonb,uuid[],integer,boolean),public.hub_opportunity_agreement(uuid,uuid),public.hub_save_opportunity_agreement(uuid,uuid,bigint,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function hub_private.opportunity_agreement(uuid,uuid),hub_private.save_opportunity_agreement(uuid,uuid,bigint,uuid,text,jsonb),public.hub_opportunity_agreement(uuid,uuid),public.hub_save_opportunity_agreement(uuid,uuid,bigint,uuid,text,jsonb) to authenticated;
create function hub_private.opportunity_agreement_pending(w uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare admin boolean:=public.hub_can(w,'admin',true);
begin
 if auth.uid() is null or not public.hub_can(w,'commercial') then raise exception 'Acesso negado' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(q)) from (
  select o.id,o.title,coalesce(v.state,'pending') as state,v.contract_review->>'status' as contract_status,
   v.contract_review->>'due_on' as due_on, o.stage, case when v.agreement->>'review_on' is not null and nullif(v.agreement->>'review_on','')::date <= (now() at time zone 'America/Fortaleza')::date then v.agreement->>'review_on' end as agreement_review_due
  from public.hub_opportunities o
  left join lateral (select a.state,a.agreement,a.contract_review from hub_private.opportunity_agreement_versions a where a.workspace_id=o.workspace_id and a.opportunity_id=o.id order by a.revision desc limit 1) v on true
  where o.workspace_id=w and (
   (v.contract_review->>'status' in ('requested','changes') and (admin or v.contract_review->>'requested_by'=auth.uid()::text))
   or (o.stage='contracting' and (admin or o.owner_id=auth.uid()))
   or (v.state='approved' and nullif(v.agreement->>'review_on','')::date <= (now() at time zone 'America/Fortaleza')::date and admin)
   or (coalesce(v.state,'pending')<>'approved' and (o.stage in ('contracting','closed') or v.state is not null)
    and (admin or (v.state='delegated' and v.agreement->>'delegate'=auth.uid()::text)
    or o.owner_id=auth.uid()))
  )
  order by nullif(v.contract_review->>'due_on','') nulls last,o.title,o.id limit 50
 ) q),'[]');
end $$;
create function public.hub_opportunity_agreement_pending(w uuid) returns jsonb
language sql security invoker set search_path='' as $$select hub_private.opportunity_agreement_pending(w)$$;
revoke all on function hub_private.opportunity_agreement_pending(uuid),public.hub_opportunity_agreement_pending(uuid) from public,anon,authenticated;
grant execute on function hub_private.opportunity_agreement_pending(uuid),public.hub_opportunity_agreement_pending(uuid) to authenticated;
-- Draft documents have their own authorization and never imply a signed contract.
create function hub_private.contract_review_document_access(path text,writing boolean) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare w uuid; o uuid;
begin
 if path !~ '^[0-9a-f-]{36}/contract-review/[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$' then return false;end if;
 begin w:=split_part(path,'/',1)::uuid;o:=split_part(path,'/',3)::uuid;
 exception when invalid_text_representation then return false;end;
 if not public.hub_can(w,'commercial') then return false;end if;
 if writing then return public.hub_can(w,'commercial',true) and exists(select 1 from public.hub_opportunities where workspace_id=w and id=o);end if;
 return exists(select 1 from hub_private.opportunity_agreement_versions v
  where v.workspace_id=w and v.opportunity_id=o and v.contract_review->>'document_path'=path
   and (public.hub_can(w,'finance') or v.contract_review->>'requested_by'=auth.uid()::text));
end $$;
revoke all on function hub_private.contract_review_document_access(text,boolean) from public,anon,authenticated;
grant execute on function hub_private.contract_review_document_access(text,boolean) to authenticated;
create policy hub_contract_review_upload on storage.objects for insert to authenticated
 with check(bucket_id='hub-private-documents' and hub_private.contract_review_document_access(name,true));
create policy hub_contract_review_download on storage.objects for select to authenticated
 using(bucket_id='hub-private-documents' and hub_private.contract_review_document_access(name,false));
notify pgrst,'reload schema';
commit;

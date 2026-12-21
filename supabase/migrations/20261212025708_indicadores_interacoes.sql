begin;

create index hub_opportunity_interaction_metrics
  on public.hub_opportunity_events(workspace_id,opportunity_id)
  where kind='interaction';

create or replace function public.hub_opportunity_metrics(
  w uuid,start_on date,end_on date,owner_filter uuid default null
)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.hub_can(w,'commercial') then
    raise exception 'Acesso negado' using errcode='42501';
  end if;
  if start_on is null or end_on is null or end_on<start_on or end_on-start_on>3660 then
    raise exception 'Período inválido' using errcode='22023';
  end if;

  return (
    with scoped as materialized (
      select id,stage,status,legacy,(created_at at time zone 'America/Fortaleza')::date created_on
      from public.hub_opportunities
      where workspace_id=w and (owner_filter is null or owner_id=owner_filter)
    ), cohort as materialized (
      select * from scoped where not legacy and created_on between start_on and end_on
    ), interactions as materialized (
      select e.opportunity_id,e.payload->>'result' result,(e.payload->>'occurred_on')::date effective_on,
        o.created_on,o.legacy
      from public.hub_opportunity_events e join scoped o on o.id=e.opportunity_id
      where e.workspace_id=w and e.kind='interaction'
    ), first_contacts as (
      select opportunity_id,created_on,min(effective_on) first_on
      from interactions where result='contact' and not legacy
      group by opportunity_id,created_on
    ), measured as (
      select first_on-created_on days from first_contacts
      where first_on between start_on and end_on and first_on>=created_on
    )
    select jsonb_build_object(
      'start',start_on,'end',end_on,
      'created',(select count(*) from cohort),
      'formalized',(select count(*) from cohort where status='won'),
      'legacy_excluded',(select count(*) from scoped where legacy),
      'stages',(select coalesce(jsonb_object_agg(stage,n),'{}') from(select stage,count(*) n from cohort group by stage)x),
      'statuses',(select coalesce(jsonb_object_agg(status,n),'{}') from(select status,count(*) n from cohort group by status)x),
      'pending',(
        select count(*) from public.hub_activities a
        join public.hub_opportunities o on (o.workspace_id,o.id)=(a.workspace_id,a.opportunity_id)
        where a.workspace_id=w and a.project_proposal_id is null and not a.support
          and a.status in('Pendente','Em andamento') and o.status in('active','waiting','paused')
          and a.due_on between start_on and end_on
          and (owner_filter is null or a.assigned_user_id=owner_filter)
      ),
      'customer_response_available',false,
      'coverage','Novas oportunidades registradas após a expansão; migração legada excluída da conversão.',
      'interactions',jsonb_build_object(
        'recorded_from',(
          select min((occurred_at at time zone 'America/Fortaleza')::date)
          from public.hub_opportunity_events where workspace_id=w and kind='interaction'
        ),
        'total',(select count(*) from interactions where effective_on between start_on and end_on),
        'outcomes',(
          select coalesce(jsonb_object_agg(result,n),'{}') from (
            select result,count(*) n from interactions
            where effective_on between start_on and end_on group by result
          ) x
        ),
        'first_contact_count',(select count(*) from measured),
        'first_contact_median_days',(select percentile_cont(0.5) within group(order by days) from measured)
      )
    )
  );
end
$$;

revoke all on function public.hub_opportunity_metrics(uuid,date,date,uuid) from public,anon;
grant execute on function public.hub_opportunity_metrics(uuid,date,date,uuid) to authenticated;

commit;
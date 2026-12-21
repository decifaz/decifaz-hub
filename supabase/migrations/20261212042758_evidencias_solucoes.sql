begin;

alter table public.hub_opportunities
 add column validated_solution_ids uuid[] not null default '{}',
 add constraint opportunity_validated_solutions_selected check(validated_solution_ids <@ solution_ids);

do $$
declare
 definition text := pg_get_functiondef('public.hub_save_opportunity(uuid,uuid,bigint,uuid,jsonb)'::regprocedure);
 allowed_fields constant text := $s$'owner_id','solution_ids','reason'$s$;
 before_insert constant text := $s$ if actual.id is null then$s$;
 update_fields constant text := $s$owner_id=person,solution_ids=ids,reason=$s$;
 event_anchor constant text := $s$ answer:=jsonb_build_object('status','saved','current',public.hub_opportunity_detail(w,saved.id));$s$;
begin
 if strpos(definition,allowed_fields)=0 or strpos(definition,before_insert)=0
  or strpos(definition,update_fields)=0 or strpos(definition,event_anchor)=0
  or strpos(definition,'ids uuid[];')=0 then
  raise exception 'Contrato de edição de negociações incompatível';
 end if;
 definition:=replace(definition,'ids uuid[];','ids uuid[];validated_ids uuid[];');
 definition:=replace(definition,allowed_fields,$s$'owner_id','solution_ids','validated_solution_ids','reason'$s$);
 definition:=replace(definition,before_insert,$s$
 if body?'validated_solution_ids' then
  if actual.id is null or jsonb_typeof(body->'validated_solution_ids') is distinct from 'array' then
   raise exception 'Valide uma solução em uma negociação existente' using errcode='22023';
  end if;
  validated_ids:=array(select distinct value::uuid from jsonb_array_elements_text(body->'validated_solution_ids') order by 1);
  if cardinality(validated_ids)>50 or array_position(validated_ids,null) is not null
   or not validated_ids <@ ids
   or exists(select 1 from unnest(validated_ids) v(id)
     where not v.id=any(actual.validated_solution_ids)
       and not exists(select 1 from public.hub_solutions s where s.workspace_id=w and s.id=v.id and s.active)) then
    raise exception 'Valide apenas soluções ativas selecionadas nesta negociação' using errcode='22023';
  end if;
 else
  validated_ids:=array(select v from unnest(actual.validated_solution_ids) v where v=any(ids) order by v);
 end if;
 if actual.id is null then$s$);
 definition:=replace(definition,update_fields,$s$owner_id=person,solution_ids=ids,validated_solution_ids=validated_ids,reason=$s$);
 definition:=replace(definition,event_anchor,$s$
 if actual.id is not null and actual.validated_solution_ids is distinct from saved.validated_solution_ids then
  insert into public.hub_opportunity_events(workspace_id,opportunity_id,actor_id,kind,description,payload)
   values(w,saved.id,auth.uid(),'solution_validation','Validação de soluções atualizada',
     jsonb_build_object('before',actual.validated_solution_ids,'after',saved.validated_solution_ids));
 end if;
 answer:=jsonb_build_object('status','saved','current',public.hub_opportunity_detail(w,saved.id));$s$);
 execute definition;
end $$;

notify pgrst,'reload schema';
commit;
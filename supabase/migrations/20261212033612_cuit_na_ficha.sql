begin;

-- Apply only to actual CUIT changes. Moving an old record or editing an
-- unrelated field preserves the original identifier.
create function hub_private.normalize_lead_cuit()
returns trigger language plpgsql set search_path='' as $$
declare previous text;
 raw text;
 digits text;
begin
 if tg_op='UPDATE' then previous:=old.profile->>'cuit'; end if;
 raw:=new.profile->>'cuit';
 if raw is not distinct from previous or coalesce(raw,'')='' then return new; end if;
 digits:=regexp_replace(raw,'[[:space:]-]','','g');
 if new.profile->>'country' is distinct from 'AR' or digits !~ '^[0-9]{11}$' then
  raise exception 'Informe um CUIT de 11 dígitos para um cadastro da Argentina' using errcode='22023';
 end if;
 new.profile:=new.profile||jsonb_build_object('cuit',digits);
 return new;
end $$;

revoke all on function hub_private.normalize_lead_cuit() from public,anon,authenticated;

create trigger hub_normalize_lead_cuit before insert or update on public.hub_leads
for each row execute function hub_private.normalize_lead_cuit();

do $$
declare definition text;
 previous text := $marker$'professional_registry','contact_same','service_area') then$marker$;
begin
 definition := pg_get_functiondef('public.hub_save_lead(uuid,uuid,bigint,jsonb)'::regprocedure);
 if strpos(definition,previous)=0 then
  raise exception 'Lista de campos da ficha incompatível';
 end if;
 execute replace(definition,previous,$marker$'professional_registry','contact_same','service_area','cuit') then$marker$);
end $$;

commit;
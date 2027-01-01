-- Only for installations which have already adopted the auditable ledger.
-- Preserve prior history but make all sharing grants inert.
begin;
alter function public.reclaim_ledger(text,jsonb) set schema ledger;
revoke all on function ledger.reclaim_ledger(text,jsonb) from public, anon, authenticated;
create function public.reclaim_ledger(command text, params jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,ledger as $$
declare
  actor text := auth.jwt()->>'sub';
  result jsonb;
begin
  if actor is null or command is null or command not in ('read','save')
     or params->>'workspace' is distinct from actor then
    raise exception 'Access denied' using errcode='42501';
  end if;
  result := ledger.reclaim_ledger(command,params);
  if command='read' then
    if result->>'role' is distinct from 'owner' then
      raise exception 'Access denied' using errcode='42501';
    end if;
    result := (result - 'members' - 'choices') || jsonb_build_object('choices',
      jsonb_build_array(jsonb_build_object('workspace',actor,'role','owner')));
  end if;
  return result;
end $$;
revoke all on function public.reclaim_ledger(text,jsonb) from public,anon;
grant execute on function public.reclaim_ledger(text,jsonb) to authenticated;
commit;

-- Requires Firebase third-party authentication on the Supabase development project.
create table public.reclaim_workspaces (
  owner_id text primary key,
  revision integer not null check (revision >= 1),
  snapshot jsonb not null check (
    jsonb_typeof(snapshot) = 'object' and
    snapshot @> '{"version":1,"isJudgeMode":false}'::jsonb and
    octet_length(snapshot::text) <= 4194304
  )
);
alter table public.reclaim_workspaces enable row level security;
revoke all on public.reclaim_workspaces from public, anon, authenticated;
grant select, insert on public.reclaim_workspaces to authenticated;
grant update(snapshot,revision) on public.reclaim_workspaces to authenticated;
create policy own_workspace on public.reclaim_workspaces for all to authenticated
  using (owner_id = (select auth.jwt()->>'sub')
    and (select auth.jwt()->'firebase'->>'sign_in_provider') = 'password')
  with check (owner_id = (select auth.jwt()->>'sub')
    and (select auth.jwt()->'firebase'->>'sign_in_provider') = 'password');

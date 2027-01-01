-- Additive, backward-compatible buyer history event log for personal dashboards.
-- Does NOT alter, drop policies on, or revoke access to public.reclaim_workspaces.
-- Rehearse in PGlite / isolated disposable database ONLY until explicitly approved.

create table public.reclaim_history_events (
  id text primary key check (length(id) between 1 and 200),
  owner_id text not null check (length(owner_id) between 1 and 128),
  operation_id text not null check (length(operation_id) between 1 and 128),
  seq integer not null check (seq >= 0),
  workspace_revision integer not null check (workspace_revision >= 1),
  buyer_id text,
  invoice_id text,
  kind text not null check (kind in (
    'buyer.created','buyer.updated','buyer.archived','buyer.restored',
    'invoice.created','invoice.corrected','invoice.confirmed','invoice.rejected','invoice.archived','invoice.restored',
    'payment.recorded','payment.reversed',
    'draft.generated','draft.approved','draft.expired',
    'handoff.opened','handoff.marked_sent',
    'reply.analyzed','reply.confirmed','reply.rejected',
    'promise.created','promise.matched','promise.fulfilled','promise.overdue',
    'dispute.opened','dispute.resolved',
    'evidence.attached',
    'workspace.baseline_imported'
  )),
  entity_id text not null check (length(entity_id) between 1 and 200),
  business_date date not null,
  recorded_at timestamptz not null default clock_timestamp(),
  review_state text not null check (review_state in ('pending','confirmed','rejected','archived','system')),
  supersedes_event_id text references public.reclaim_history_events(id),
  source text not null check (length(source) between 1 and 80),
  payload jsonb not null default '{}'::jsonb check (
    jsonb_typeof(payload) = 'object' and
    octet_length(payload::text) <= 32768
  ),
  unique (owner_id, operation_id, seq)
);

create index reclaim_history_owner_buyer_date_idx
  on public.reclaim_history_events (owner_id, buyer_id, business_date desc, recorded_at desc, seq desc);

create index reclaim_history_owner_date_idx
  on public.reclaim_history_events (owner_id, business_date desc, recorded_at desc, seq desc);

alter table public.reclaim_history_events enable row level security;
revoke all on public.reclaim_history_events from public, anon, authenticated;
-- Append-only: authenticated users can SELECT and INSERT their own rows only (no UPDATE/DELETE).
grant select, insert on public.reclaim_history_events to authenticated;

create policy own_history_select on public.reclaim_history_events for select to authenticated
  using (owner_id = (select auth.jwt()->>'sub')
    and (select auth.jwt()->'firebase'->>'sign_in_provider') = 'password');

create policy own_history_insert on public.reclaim_history_events for insert to authenticated
  with check (owner_id = (select auth.jwt()->>'sub')
    and (select auth.jwt()->'firebase'->>'sign_in_provider') = 'password');

-- Enforce same-owner, same-buyer, non-self supersession links.
create function public.reclaim_history_check_supersession()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  v_parent record;
begin
  if new.supersedes_event_id is null then
    return new;
  end if;
  if new.supersedes_event_id = new.id then
    raise exception 'Self-referencing supersedes_event_id is not allowed';
  end if;
  select owner_id, buyer_id into v_parent
    from public.reclaim_history_events
    where id = new.supersedes_event_id;
  if not found then
    raise exception 'Referenced supersedes_event_id not found or inaccessible';
  end if;
  if v_parent.owner_id <> new.owner_id then
    raise exception 'Cross-owner supersedes_event_id is not allowed';
  end if;
  if new.buyer_id is not null and v_parent.buyer_id is not null and v_parent.buyer_id <> new.buyer_id then
    raise exception 'Cross-buyer supersedes_event_id is not allowed';
  end if;
  return new;
end $$;

create trigger reclaim_history_supersession_trg
  before insert on public.reclaim_history_events
  for each row execute function public.reclaim_history_check_supersession();

-- Atomic transactional save: updates public.reclaim_workspaces AND inserts history events
-- in ONE PostgreSQL transaction. Any event failure rolls back the workspace update too.
create function public.reclaim_save_with_history(
  p_owner_id text,
  p_expected integer,
  p_operation text,
  p_snapshot jsonb,
  p_events jsonb default '[]'::jsonb
)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  v_sub text := (select auth.jwt()->>'sub');
  v_provider text := (select auth.jwt()->'firebase'->>'sign_in_provider');
  v_existing record;
  v_clean jsonb;
  v_wrapped jsonb;
  v_next_rev integer;
  v_evt jsonb;
  v_count integer := 0;
begin
  if v_sub is null or v_provider <> 'password' or p_owner_id <> v_sub then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if p_expected is null or p_expected < 0 or p_operation is null or length(p_operation) = 0 or length(p_operation) > 128 then
    raise exception 'Invalid save parameters';
  end if;
  if p_snapshot is null or jsonb_typeof(p_snapshot) <> 'object'
     or not (p_snapshot @> '{"version":1,"isJudgeMode":false,"sampleLoaded":false}'::jsonb)
     or jsonb_typeof(p_snapshot->'profile') <> 'object'
     or jsonb_typeof(p_snapshot->'settings') <> 'object'
     or jsonb_typeof(p_snapshot->'checklist') <> 'object'
     or jsonb_typeof(p_snapshot->'buyers') <> 'array'
     or jsonb_typeof(p_snapshot->'invoices') <> 'array'
     or jsonb_typeof(p_snapshot->'payments') <> 'array' then
    raise exception 'Invalid snapshot shape';
  end if;
  if p_events is null or jsonb_typeof(p_events) <> 'array' then
    raise exception 'Events must be a JSON array';
  end if;

  -- Strip hot-projection-bloating historyEvents from reclaim_workspaces row.
  v_clean := p_snapshot - 'historyEvents' - '_operation';
  v_wrapped := v_clean || jsonb_build_object('_operation', p_operation);
  if octet_length(v_wrapped::text) > 4194304 then
    raise exception 'Snapshot exceeds 4 MiB limit';
  end if;

  select owner_id, revision, snapshot into v_existing
    from public.reclaim_workspaces
    where owner_id = p_owner_id
    for update;

  -- Idempotent retry after lost acknowledgement: exact same operation + content.
  if found and v_existing.revision = p_expected + 1 and v_existing.snapshot = v_wrapped then
    return jsonb_build_object(
      'workspace', p_owner_id,
      'revision', v_existing.revision,
      'operation', p_operation,
      'idempotent', true,
      'eventCount', 0
    );
  end if;

  if p_expected = 0 then
    if found then
      return jsonb_build_object('workspace', p_owner_id, 'revision', v_existing.revision, 'conflict', true);
    end if;
    v_next_rev := 1;
    insert into public.reclaim_workspaces (owner_id, revision, snapshot)
      values (p_owner_id, v_next_rev, v_wrapped);
  else
    if not found or v_existing.revision <> p_expected then
      return jsonb_build_object(
        'workspace', p_owner_id,
        'revision', coalesce(v_existing.revision, 0),
        'conflict', true
      );
    end if;
    v_next_rev := p_expected + 1;
    update public.reclaim_workspaces
      set revision = v_next_rev, snapshot = v_wrapped
      where owner_id = p_owner_id and revision = p_expected;
  end if;

  -- Insert all history events inside the same transaction. Any failure rolls back everything.
  for v_evt in select * from jsonb_array_elements(p_events) loop
    insert into public.reclaim_history_events (
      id, owner_id, operation_id, seq, workspace_revision,
      buyer_id, invoice_id, kind, entity_id,
      business_date, recorded_at, review_state, supersedes_event_id,
      source, payload
    ) values (
      v_evt->>'id',
      p_owner_id,
      p_operation,
      (v_evt->>'seq')::integer,
      v_next_rev,
      nullif(v_evt->>'buyerId', ''),
      nullif(v_evt->>'invoiceId', ''),
      v_evt->>'kind',
      v_evt->>'entityId',
      (v_evt->>'businessDate')::date,
      coalesce((v_evt->>'recordedAt')::timestamptz, clock_timestamp()),
      v_evt->>'reviewState',
      nullif(v_evt->>'supersedesEventId', ''),
      v_evt->>'source',
      coalesce(v_evt->'payload', '{}'::jsonb)
    );
    v_count := v_count + 1;
  end loop;

  return jsonb_build_object(
    'workspace', p_owner_id,
    'revision', v_next_rev,
    'operation', p_operation,
    'eventCount', v_count
  );
end $$;

revoke all on function public.reclaim_save_with_history(text, integer, text, jsonb, jsonb) from public, anon;
grant execute on function public.reclaim_save_with_history(text, integer, text, jsonb, jsonb) to authenticated;

-- Idempotent baseline backfill for existing public.reclaim_workspaces rows.
-- Safe to re-run: deterministic operation_id & event IDs turn repeat runs into a clean no-op.
create function public.reclaim_backfill_baseline_history(p_owner_id text)
returns jsonb language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  v_sub text := (select auth.jwt()->>'sub');
  v_provider text := (select auth.jwt()->'firebase'->>'sign_in_provider');
  v_ws record;
  v_op text;
  v_seq integer := 0;
  v_today date := (clock_timestamp() at time zone 'Asia/Kolkata')::date;
  v_now timestamptz := clock_timestamp();
  v_item jsonb;
  v_buyers integer := 0;
  v_invoices integer := 0;
  v_payments integer := 0;
  v_facts integer := 0;
  v_inv_paise bigint := 0;
  v_pay_paise bigint := 0;
begin
  if v_sub is null or v_provider <> 'password' or p_owner_id <> v_sub then
    raise exception 'Access denied' using errcode = '42501';
  end if;

  select owner_id, revision, snapshot into v_ws
    from public.reclaim_workspaces
    where owner_id = p_owner_id;
  if not found then
    return jsonb_build_object('workspace', p_owner_id, 'found', false, 'insertedCount', 0);
  end if;

  v_op := 'baseline-rev-' || v_ws.revision::text;
  if exists (
    select 1 from public.reclaim_history_events
    where owner_id = p_owner_id and operation_id = v_op
  ) then
    return jsonb_build_object(
      'workspace', p_owner_id,
      'revision', v_ws.revision,
      'alreadyBackfilled', true,
      'insertedCount', 0
    );
  end if;

  select count(*) into v_buyers from jsonb_array_elements(coalesce(v_ws.snapshot->'buyers', '[]'::jsonb));
  select count(*), coalesce(sum((x->>'principalPaise')::bigint), 0)
    into v_invoices, v_inv_paise
    from jsonb_array_elements(coalesce(v_ws.snapshot->'invoices', '[]'::jsonb)) x;
  select count(*), coalesce(sum((x->>'amountPaise')::bigint), 0)
    into v_payments, v_pay_paise
    from jsonb_array_elements(coalesce(v_ws.snapshot->'payments', '[]'::jsonb)) x;
  select count(*) into v_facts from jsonb_array_elements(coalesce(v_ws.snapshot->'facts', '[]'::jsonb));

  insert into public.reclaim_history_events (
    id, owner_id, operation_id, seq, workspace_revision,
    buyer_id, invoice_id, kind, entity_id,
    business_date, recorded_at, review_state, source, payload
  ) values (
    p_owner_id || ':' || v_op || ':' || v_seq::text,
    p_owner_id, v_op, v_seq, v_ws.revision,
    null, null, 'workspace.baseline_imported', p_owner_id,
    v_today, v_now, 'system', 'baseline_migration',
    jsonb_build_object(
      'revision', v_ws.revision,
      'buyers', v_buyers,
      'invoices', v_invoices,
      'payments', v_payments,
      'facts', v_facts,
      'invoicePrincipalPaise', v_inv_paise,
      'receiptsPaise', v_pay_paise
    )
  );
  v_seq := v_seq + 1;

  for v_item in select * from jsonb_array_elements(coalesce(v_ws.snapshot->'buyers', '[]'::jsonb)) loop
    insert into public.reclaim_history_events (
      id, owner_id, operation_id, seq, workspace_revision,
      buyer_id, invoice_id, kind, entity_id,
      business_date, recorded_at, review_state, source, payload
    ) values (
      p_owner_id || ':' || v_op || ':' || v_seq::text,
      p_owner_id, v_op, v_seq, v_ws.revision,
      v_item->>'id', null, 'buyer.created', v_item->>'id',
      coalesce(nullif(v_item->>'createdAt', '')::date, v_today), v_now,
      'confirmed', 'baseline_migration',
      jsonb_build_object('id', v_item->>'id', 'name', v_item->>'name', 'provenance', v_item->>'provenance')
    );
    v_seq := v_seq + 1;
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(v_ws.snapshot->'invoices', '[]'::jsonb)) loop
    insert into public.reclaim_history_events (
      id, owner_id, operation_id, seq, workspace_revision,
      buyer_id, invoice_id, kind, entity_id,
      business_date, recorded_at, review_state, source, payload
    ) values (
      p_owner_id || ':' || v_op || ':' || v_seq::text,
      p_owner_id, v_op, v_seq, v_ws.revision,
      v_item->>'buyerId', v_item->>'id', 'invoice.created', v_item->>'id',
      coalesce(nullif(v_item->>'invoiceDate', '')::date, v_today), v_now,
      case when v_item->>'status' = 'confirmed' then 'confirmed' else 'pending' end,
      'baseline_migration',
      jsonb_build_object(
        'id', v_item->>'id',
        'invoiceNumber', v_item->>'invoiceNumber',
        'principalPaise', (v_item->>'principalPaise')::bigint,
        'status', v_item->>'status',
        'invoiceDate', v_item->>'invoiceDate'
      )
    );
    v_seq := v_seq + 1;
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(v_ws.snapshot->'payments', '[]'::jsonb)) loop
    insert into public.reclaim_history_events (
      id, owner_id, operation_id, seq, workspace_revision,
      buyer_id, invoice_id, kind, entity_id,
      business_date, recorded_at, review_state, source, payload
    ) values (
      p_owner_id || ':' || v_op || ':' || v_seq::text,
      p_owner_id, v_op, v_seq, v_ws.revision,
      v_item->>'buyerId', v_item->>'invoiceId', 'payment.recorded', v_item->>'id',
      coalesce(nullif(v_item->>'paidDate', '')::date, v_today), v_now,
      'confirmed', 'baseline_migration',
      jsonb_build_object(
        'id', v_item->>'id',
        'invoiceId', v_item->>'invoiceId',
        'amountPaise', (v_item->>'amountPaise')::bigint,
        'paidDate', v_item->>'paidDate',
        'reference', v_item->>'reference'
      )
    );
    v_seq := v_seq + 1;
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(v_ws.snapshot->'facts', '[]'::jsonb)) loop
    insert into public.reclaim_history_events (
      id, owner_id, operation_id, seq, workspace_revision,
      buyer_id, invoice_id, kind, entity_id,
      business_date, recorded_at, review_state, source, payload
    ) values (
      p_owner_id || ':' || v_op || ':' || v_seq::text,
      p_owner_id, v_op, v_seq, v_ws.revision,
      v_item->>'buyerId', nullif(v_item->>'invoiceId', ''),
      case
        when v_item->>'kind' = 'dispute' then 'dispute.opened'
        when v_item->>'kind' = 'promise' then 'promise.created'
        when v_item->>'kind' = 'draft' then 'draft.generated'
        when v_item->>'kind' = 'opened' then 'handoff.opened'
        when v_item->>'kind' = 'markedSent' then 'handoff.marked_sent'
        else 'evidence.attached'
      end,
      v_item->>'id',
      coalesce(nullif(v_item->>'businessDate', '')::date, v_today), v_now,
      case when v_item->>'review' in ('pending','confirmed','rejected') then v_item->>'review' else 'confirmed' end,
      'baseline_migration',
      jsonb_build_object('factKind', v_item->>'kind', 'summary', left(coalesce(v_item->>'value', ''), 300))
    );
    v_seq := v_seq + 1;
  end loop;

  return jsonb_build_object(
    'workspace', p_owner_id,
    'revision', v_ws.revision,
    'alreadyBackfilled', false,
    'insertedCount', v_seq
  );
end $$;

revoke all on function public.reclaim_backfill_baseline_history(text) from public, anon;
grant execute on function public.reclaim_backfill_baseline_history(text) to authenticated;

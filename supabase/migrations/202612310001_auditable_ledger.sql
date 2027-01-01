-- Apply in isolation. Freeze v1 before replacing the public write path.
begin;
drop policy own_workspace on public.reclaim_workspaces;
revoke all on public.reclaim_workspaces from public, anon, authenticated;
revoke update(snapshot,revision) on public.reclaim_workspaces from authenticated;
create schema ledger;
revoke all on schema ledger from public, anon, authenticated;

-- One supplier per founding owner. The JSON projection keeps v1 calculation inputs intact.
create table ledger.workspaces (
  workspace text primary key,
  revision integer not null default 0 check (revision >= 0),
  snapshot jsonb,
  status text not null default 'active' check(status in ('active','staged','archived')),
  legacy_revision integer
);
create table ledger.members (
  workspace text references ledger.workspaces,
  subject text not null,
  access text not null check(access in ('owner','ca','staff')),
  primary key(workspace, subject),
  check ((workspace=subject) = (access='owner'))
);
create table ledger.access_log (
  workspace text references ledger.workspaces, actor text not null, subject text not null,
  decision text not null, recorded timestamptz not null default clock_timestamp()
);
create table ledger.operations (
  workspace text references ledger.workspaces, operation text not null, reversal text,
  actor text not null, expected integer not null, proposal jsonb not null,
  recorded timestamptz not null default clock_timestamp(), result jsonb not null,
  primary key(workspace,operation)
);
create table ledger.versions (
  version bigint generated always as identity primary key,
  workspace text references ledger.workspaces, kind text not null, entity text not null,
  revision integer not null, author text not null, source text not null,
  business_date date not null, recorded timestamptz not null default clock_timestamp(),
  review text not null, supersedes bigint references ledger.versions, payload jsonb not null,
  unique(workspace,kind,entity,revision)
);
-- Keep register keys reserved even after archiving a row.
create table ledger.register (
  workspace text references ledger.workspaces, invoice text not null, buyer text not null,
  fiscal_year integer not null, number text not null, fingerprint text,
  primary key(workspace,invoice), unique(workspace,fiscal_year,number), unique(workspace,fingerprint)
);
create table ledger.receipts (
  workspace text references ledger.workspaces, receipt text not null,
  buyer text not null, paid date not null, reference text,
  amount bigint not null check(amount between 1 and 9007199254740991),
  author text not null, recorded timestamptz not null default clock_timestamp(),
  primary key(workspace,receipt), unique(workspace,reference)
);
-- One whole-receipt allocation per V1 posting.
create table ledger.allocations (
  workspace text, receipt text, invoice text not null, amount bigint not null check(amount>0),
  primary key(workspace,receipt),
  foreign key(workspace,receipt) references ledger.receipts,
  foreign key(workspace,invoice) references ledger.register
);
create table ledger.reversals (
  workspace text, receipt text, author text not null, revision integer not null,
  recorded timestamptz not null default clock_timestamp(), primary key(workspace,receipt),
  foreign key(workspace,receipt) references ledger.receipts
);

create function ledger.day(value text) returns date language plpgsql immutable as $$
begin
  if value is null or value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Invalid calendar date'; end if;
  return value::date;
end $$;

create function ledger.key(value text) returns text language sql immutable as $$
  select nullif(upper(btrim(regexp_replace(value,'[[:space:]]+',' ','g'))),'')
$$;

create function ledger.apply(w text, actor text, rev integer, old_state jsonb, s jsonb, reverse_id text default null)
returns void language plpgsql set search_path=pg_catalog,ledger as $$
#variable_conflict use_variable
declare
  today date := (clock_timestamp() at time zone 'Asia/Kolkata')::date;
  collection text; item jsonb; previous jsonb; prior bigint; current_kind text;
  inv jsonb; paid date; ref text; amount bigint; issued date; fy int;
  review_state text; event_date date; record_source text;
begin
  if (s @> '{"version":1,"isJudgeMode":false,"sampleLoaded":false}'
      and jsonb_typeof(s->'profile')='object' and jsonb_typeof(s->'settings')='object'
      and jsonb_typeof(s->'checklist')='object' and jsonb_typeof(s->'buyers')='array'
      and jsonb_typeof(s->'payments')='array' and jsonb_typeof(s->'invoices')='array'
      and jsonb_typeof(s#>'{profile,name}')='string'
      and jsonb_typeof(s#>'{profile,email}')='string'
      and jsonb_typeof(s#>'{profile,phone}')='string'
      and jsonb_typeof(s#>'{profile,isTrader}')='boolean'
      and jsonb_typeof(s#>'{profile,udyamRegistered}')='boolean'
      and s#>>'{profile,supplierClass}' in ('micro','small','medium')
      and jsonb_typeof(s#>'{settings,bankRateBps}')='number'
      and s#>>'{settings,bankRateBps}' ~ '^[0-9]{1,5}$'
      and (s#>>'{settings,bankRateBps}')::numeric between 0 and 3000
      and octet_length(s::text)<=4194304) is not true then raise exception 'Unsupported workspace'; end if;
  if s#>>'{settings,asOfOverride}' is not null then perform day(s#>>'{settings,asOfOverride}'); end if;

  foreach collection in array array['buyers','invoices','facts','payments'] loop
    if jsonb_typeof(s->collection) <> 'array' or exists (
      select 1 from jsonb_array_elements(s->collection) x
      group by x->>'id' having count(*)>1 or key(x->>'id') is null
    ) then raise exception 'Invalid or repeated ID'; end if;

    for item in select * from jsonb_array_elements(s->collection) loop
      if jsonb_typeof(item->'id') is distinct from 'string' or item->>'provenance'='sample' then
        raise exception 'Invalid record';
      end if;
      select x into previous from jsonb_array_elements(old_state->collection) x where x->>'id'=item->>'id';
      if collection<>'buyers' and not exists (
        select 1 from jsonb_array_elements(s->'buyers') b where b->'id'=item->'buyerId'
      ) then raise exception 'Missing buyer'; end if;
      current_kind := collection;
      review_state := 'confirmed';
      event_date := today;
      record_source := coalesce(item->>'provenance','manual');
      if collection='buyers' then
        if jsonb_typeof(item->'name') is distinct from 'string' or key(item->>'name') is null
           or (item->>'gstin' is not null and jsonb_typeof(item->'gstin')<>'string') or jsonb_typeof(item->'email') is distinct from 'string'
           or jsonb_typeof(item->'phone') is distinct from 'string' then raise exception 'Incomplete buyer'; end if;
      elsif collection='invoices' then
        issued := day(item->>'invoiceDate');
        if item->>'acceptanceDate' is not null then perform day(item->>'acceptanceDate'); end if;
        if item->>'deliveryDate' is not null then perform day(item->>'deliveryDate'); end if;
        if (item->>'deliveryDate')::date<issued or
          (item->>'acceptanceDate')::date<coalesce((item->>'deliveryDate')::date,issued)
          then raise exception 'Invalid date order'; end if;
        fy := extract(year from issued - interval '3 months');
        if (jsonb_typeof(item->'principalPaise')='number' and item->>'principalPaise' ~ '^[1-9][0-9]*$'
            and (item->>'principalPaise')::numeric<=100000000000
            and item->>'status' in ('confirmed','unconfirmed')
            and jsonb_typeof(item->'hasWrittenAgreement')='boolean'
            and jsonb_typeof(item->'invoiceNumber')='string'
            and item ?& array['deliveryDate','acceptanceDate','agreedCreditDays']
            and (item->'agreedCreditDays'='null' or (jsonb_typeof(item->'agreedCreditDays')='number'
              and item->>'agreedCreditDays' ~ '^[0-9]{1,3}$' and (item->>'agreedCreditDays')::int<=365))
            and jsonb_typeof(item->'unreadableFields')='array'
            and not exists(select from jsonb_array_elements(item->'unreadableFields') f where jsonb_typeof(f)<>'string')
            and jsonb_typeof(item->'fieldQuotes')='object'
            and not exists(select from jsonb_each(item->'fieldQuotes') q where jsonb_typeof(q.value)<>'string')
            and (item->>'status'<>'confirmed' or item->>'provenance' in ('confirmed','manual'))
            and key(item->>'invoiceNumber') is not null) is not true then raise exception 'Invalid invoice'; end if;
        if previous is null then
          insert into register values(w,item->>'id',item->>'buyerId',fy,key(item->>'invoiceNumber'),nullif(item->>'sourceFingerprint',''));
        elsif not exists (select 1 from register where workspace=w and invoice=item->>'id'
          and buyer=item->>'buyerId' and fiscal_year=fy and number=key(item->>'invoiceNumber')
          and fingerprint is not distinct from nullif(item->>'sourceFingerprint','')) then
          raise exception 'Invoice identity changed';
        end if;
        review_state := item->>'status';
        event_date := issued;
      elsif collection='facts' then
        current_kind := item->>'kind';
        review_state := item->>'review';
        event_date := day(item->>'businessDate');
        record_source := item->>'source';
        if (current_kind in ('alias','registration','customerCode','site','contact','dispute','promise',
            'preference','evidence','acceptance','terms','draft','opened','markedSent')
            and review_state in ('confirmed','pending','rejected') and key(record_source) is not null
            and key(item->>'value') is not null and (current_kind<>'alias' or review_state='confirmed')
            and (previous is null or (previous->'kind'=item->'kind' and previous->'buyerId'=item->'buyerId'))
            and (item->>'invoiceId' is null or exists (select from jsonb_array_elements(s->'invoices') i
                where i->'id'=item->'invoiceId' and i->'buyerId'=item->'buyerId'))) is not true
        then raise exception 'Invalid fact'; end if;
      else
        select i into inv from jsonb_array_elements(s->'invoices') i where i->'id'=item->'invoiceId';
        paid := day(item->>'paidDate');
        if (inv->'buyerId'=item->'buyerId' and inv->>'status'='confirmed'
            and (item->>'reference' is null or jsonb_typeof(item->'reference')='string')
            and item->>'provenance' in ('manual','confirmed')
            and paid between day(inv->>'invoiceDate') and today
            and jsonb_typeof(item->'amountPaise')='number' and item->>'amountPaise' ~ '^[1-9][0-9]*$') is not true
        then raise exception 'Invalid allocation'; end if;
        if previous is not null and previous<>item then raise exception 'Reverse before correcting'; end if;
        if previous is null then
          if old_state is not null and paid>coalesce((s#>>'{settings,asOfOverride}')::date,today) then
            raise exception 'After reporting date'; end if;
          ref := key(item->>'reference');
          amount := (item->>'amountPaise')::bigint;
          if exists(select from receipts r where r.workspace=w and r.buyer=item->>'buyerId'
            and r.paid=paid and r.amount=amount and (ref is null or r.reference is null)
            and not exists(select from reversals t where t.workspace=w and t.receipt=r.receipt))
          then raise exception 'Receipt requires review'; end if;
          insert into receipts(workspace,receipt,buyer,paid,reference,amount,author)
            values(w,item->>'id',item->>'buyerId',paid,ref,amount,actor);
          insert into allocations values(w,item->>'id',item->>'invoiceId',amount);
        end if;
        event_date := paid;
        review_state := 'verified';
      end if;
      if previous is distinct from item then
        select version into prior from versions where workspace=w and kind=current_kind and entity=item->>'id'
          order by version desc limit 1;
        if prior is not null and previous is null then raise exception 'Archived ID'; end if;
        insert into versions(workspace,kind,entity,revision,author,source,business_date,review,supersedes,payload)
          values(w,current_kind,item->>'id',rev,actor,record_source,event_date,review_state,prior,item);
      end if;
    end loop;

    for previous in select x from jsonb_array_elements(old_state->collection) x
      where not exists(select from jsonb_array_elements(s->collection) y where x->'id'=y->'id') loop
      if collection='payments' then
        if reverse_id is distinct from (previous->>'id') then raise exception 'Explicit reversal required'; end if;
        if not exists(select from jsonb_array_elements(s->'invoices') i where i->'id'=previous->'invoiceId')
          then raise exception 'Reverse separately before archiving'; end if;
        insert into reversals(workspace,receipt,author,revision) values(w,previous->>'id',actor,rev);
      end if;
      current_kind := case when collection='facts' then previous->>'kind' else collection end;
      insert into versions(workspace,kind,entity,revision,author,source,business_date,review,supersedes,payload)
        select w,current_kind,entity,rev,actor,'manual',today,
          case when collection='payments' then 'reversed' else 'archived' end,version,previous
          from versions where workspace=w and kind=current_kind and entity=previous->>'id' order by version desc limit 1;
    end loop;
  end loop;
  if exists(select from allocations a join jsonb_array_elements(s->'invoices') i on i->>'id'=a.invoice
    where a.workspace=w and not exists(select from reversals t where t.workspace=w and t.receipt=a.receipt)
    group by i having sum(a.amount)>(i->>'principalPaise')::bigint) then raise exception 'Overallocated'; end if;
  if reverse_id is not null and not exists (
    select from reversals where workspace=w and receipt=reverse_id and revision=rev
  ) then raise exception 'Missing reversal'; end if;
  update workspaces set snapshot=s,revision=rev where workspace=w;
end $$;

-- Offline operator only. Invalid or ambiguous rows remain frozen for investigation.
create function ledger.stage(w text) returns void language plpgsql set search_path=pg_catalog,ledger as $$
declare legacy public.reclaim_workspaces;
begin
  select * into strict legacy from public.reclaim_workspaces where owner_id=w for share;
  insert into workspaces(workspace,status,legacy_revision) values(w,'staged',legacy.revision);
  insert into members values(w,w,'owner');
  perform ledger.apply(w,'v1-import',1,null,legacy.snapshot);
end $$;

-- Run only after independent reconciliation and restore. Never replace newer work.
create function ledger.activate(w text, expected integer) returns void language plpgsql set search_path=pg_catalog,ledger as $$
begin
  update workspaces t set status='active' from public.reclaim_workspaces v
   where t.workspace=w and t.status='staged' and t.revision=1 and v.owner_id=w
     and v.revision=expected and t.legacy_revision=expected and v.snapshot=t.snapshot;
  if not found then raise exception 'Migration mismatch'; end if;
end $$;

create function public.reclaim_ledger(command text, params jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,ledger as $$
declare
  claims jsonb := auth.jwt();
  actor_id text := claims->>'sub';
  w text := params->>'workspace';
  subject_id text := params->>'subject';
  desired text := params->>'role';
  access_role text;
  current_row workspaces;
  op text := params->>'operation';
  proposed jsonb := params->'snapshot';
  expected_rev integer := (params->>'expected')::integer;
  prior operations;
  result jsonb;
begin
  if (key(actor_id) is not null and claims#>>'{firebase,sign_in_provider}'='password'
      and (claims->>'exp')::bigint > extract(epoch from clock_timestamp())) is not true
    then raise exception 'Invalid session' using errcode='42501'; end if;

  if command='read' and w=actor_id and not exists(select from public.reclaim_workspaces where owner_id=w) then
    insert into workspaces(workspace) values(w) on conflict do nothing;
    if found then insert into members values(w,w,'owner'); end if;
  end if;
  -- Lock before checking current membership and expected revision, including on retries.
  select * into current_row from workspaces where workspace=w and status='active' for update;
  select access into access_role from members where workspace=w and subject=actor_id;
  if current_row.workspace is null or access_role is null then
    raise exception 'Access denied' using errcode='42501'; end if;
  if command='read' then
    return jsonb_build_object('workspace',w,'role',access_role,'revision',current_row.revision,
      'snapshot',current_row.snapshot,'choices',(select jsonb_agg(jsonb_build_object(
        'workspace',m.workspace,'role',m.access,'name',t.snapshot#>>'{profile,name}') order by m.workspace)
        from members m join workspaces t using(workspace) where m.subject=actor_id and t.status='active'),
      'members',case when access_role='owner' then (select jsonb_agg(jsonb_build_object(
        'subject',m.subject,'role',m.access)) from members m where m.workspace=w and m.subject<>actor_id) end);
  elsif command='member' and access_role='owner' and subject_id<>w and key(subject_id) is not null
        and desired in ('ca','staff','remove') then
    if desired='remove' then
      delete from members where workspace=w and subject=subject_id;
    else
      insert into members values(w,subject_id,desired) on conflict(workspace,subject) do update set access=desired;
    end if;
    insert into access_log(workspace,actor,subject,decision) values(w,actor_id,subject_id,desired);
    return jsonb_build_object('workspace',w,'role',desired);
  elsif command='save' and access_role in ('owner','staff') then
    if key(op) is null or length(op)>128 or expected_rev is null or expected_rev<0
      or proposed is null or octet_length(proposed::text)>4194304 then raise exception 'Invalid operation'; end if;
    select * into prior from operations where workspace=w and operation=op;
    if found then
      if prior.actor<>actor_id or prior.reversal is distinct from (params->>'reversal') or prior.proposal<>proposed or prior.expected<>expected_rev
        then raise exception 'Operation already used'; end if;
      return prior.result;
    end if;
    if expected_rev<>current_row.revision then
      result := jsonb_build_object('workspace',w,'revision',current_row.revision,'conflict',true);
    else
      perform ledger.apply(w,actor_id,expected_rev+1,current_row.snapshot,proposed,params->>'reversal');
      result := jsonb_build_object('workspace',w,'revision',expected_rev+1,'operation',op);
    end if;
    insert into operations(workspace,operation,actor,expected,proposal,result,reversal)
      values(w,op,actor_id,expected_rev,proposed,result,params->>'reversal');
    return result;
  end if;
  raise exception 'Access denied' using errcode='42501';
end $$;

revoke all on all functions in schema ledger from public, anon, authenticated;
revoke all on all tables in schema ledger from public, anon, authenticated;
revoke all on function public.reclaim_ledger(text,jsonb) from public,anon;
grant execute on function public.reclaim_ledger(text,jsonb) to authenticated;
commit;

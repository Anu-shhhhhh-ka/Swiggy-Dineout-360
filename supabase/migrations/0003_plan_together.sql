-- Dineout 360 v4.1 — real Plan Together (shared plans across phones).
-- Apply after 0001 and 0002. Same pattern as research: private schema, no table grants, RLS on,
-- browsers talk only to SECURITY DEFINER functions that validate every input.
--
-- Access model (no accounts needed, like the brief asks):
-- - The ORGANISER gets a secret organiser key when creating a plan. Only that key can rewrite the plan.
-- - A FRIEND opens the invite link (unguessable 10-character code), picks their name, and gets a
--   secret member key for that one guest. With it they can only: vote, set diet/arrival, propose a dish
--   for themselves, withdraw their own proposal. The organiser approves proposals and confirms bookings.
-- - Keys are stored only as SHA-256 hashes. Plans expire after 14 days.
-- - What is shared: guest names, votes, diets, the booking summary, dishes and who shares them, rides.
--   What is NEVER shared: personal budgets (they stay on each phone), payment details, research data.

create schema if not exists dine;
revoke all on schema dine from public;

create table if not exists dine.plans (
  id                  uuid primary key default gen_random_uuid(),
  code                text not null unique check (code ~ '^[A-Z0-9]{10}$'),
  organiser_key_hash  text not null,
  state               jsonb not null check (jsonb_typeof(state) = 'object' and pg_column_size(state) <= 80000),
  version             integer not null default 1,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  expires_at          timestamptz not null default now() + interval '14 days'
);
create table if not exists dine.members (
  plan_id         uuid not null references dine.plans(id) on delete cascade,
  participant_id  text not null check (participant_id ~ '^p[0-9]{1,2}$'),
  key_hash        text not null,
  joined_at       timestamptz not null default now(),
  primary key (plan_id, participant_id)
);
alter table dine.plans enable row level security;
alter table dine.members enable row level security;
revoke all on all tables in schema dine from public, anon, authenticated;

create table if not exists dine.rate_limits (key text not null, window_start timestamptz not null, count integer not null default 0, primary key (key, window_start));
alter table dine.rate_limits enable row level security;
revoke all on dine.rate_limits from public, anon, authenticated;

create or replace function dine.hash(t text) returns text language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(t, 'UTF8')), 'hex') $$;
create or replace function dine.new_secret() returns text language sql volatile set search_path = '' as $$ select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') $$;
create or replace function dine.limit_hit(p_key text, p_max integer) returns void language plpgsql security definer set search_path = '' as $$
declare c integer; w timestamptz := date_trunc('minute', now());
begin
  insert into dine.rate_limits as r (key, window_start, count) values (p_key, w, 1)
  on conflict (key, window_start) do update set count = r.count + 1 returning r.count into c;
  if c > p_max then raise exception 'rate limit exceeded' using errcode = 'P0429'; end if;
  delete from dine.rate_limits where window_start < now() - interval '1 hour';
end $$;

-- Index of a guest in state.group.participants, or null.
create or replace function dine.pidx(s jsonb, pid text) returns integer language sql immutable set search_path = '' as $$
  select (o - 1)::integer from jsonb_array_elements(coalesce(s -> 'group' -> 'participants', '[]'::jsonb)) with ordinality as t(p, o) where p ->> 'id' = pid limit 1
$$;

create or replace function dine.live_plan(p_code text) returns dine.plans language plpgsql stable security definer set search_path = '' as $$
declare r dine.plans;
begin
  select * into r from dine.plans where code = upper(coalesce(p_code, '')) and expires_at > now();
  if r.id is null then raise exception 'plan not found or expired' using errcode = 'P0002'; end if;
  return r;
end $$;

-- ---------- organiser ----------
create or replace function public.plan_create(p_state jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare k text := dine.new_secret(); c text; tries integer := 0;
begin
  perform dine.limit_hit('create:' || coalesce(research.client_ip_hash(), 'none'), 20);
  if jsonb_typeof(p_state) is distinct from 'object' or jsonb_typeof(p_state -> 'group' -> 'participants') is distinct from 'array' then raise exception 'invalid plan' using errcode = '22023'; end if;
  loop
    c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
    exit when not exists (select 1 from dine.plans where code = c);
    tries := tries + 1; if tries > 5 then raise exception 'could not allocate code'; end if;
  end loop;
  insert into dine.plans (code, organiser_key_hash, state) values (c, dine.hash(k), p_state);
  return jsonb_build_object('code', c, 'organiser_key', k, 'version', 1);
end $$;

create or replace function public.plan_update(p_code text, p_key text, p_state jsonb, p_base_version integer) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r dine.plans := dine.live_plan(p_code);
begin
  perform dine.limit_hit('upd:' || r.code, 120);
  if r.organiser_key_hash <> dine.hash(coalesce(p_key, '')) then raise exception 'not the organiser' using errcode = '42501'; end if;
  if jsonb_typeof(p_state) is distinct from 'object' then raise exception 'invalid plan' using errcode = '22023'; end if;
  if r.version <> p_base_version then
    return jsonb_build_object('ok', false, 'conflict', true, 'version', r.version, 'state', r.state);
  end if;
  update dine.plans set state = p_state, version = version + 1, updated_at = now() where id = r.id;
  return jsonb_build_object('ok', true, 'version', r.version + 1);
end $$;

-- ---------- anyone with the invite code ----------
create or replace function public.plan_get(p_code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r dine.plans := dine.live_plan(p_code);
begin
  perform dine.limit_hit('get:' || r.code || ':' || coalesce(research.client_ip_hash(), 'none'), 90);
  return jsonb_build_object('code', r.code, 'version', r.version, 'state', r.state, 'updated_at', r.updated_at,
    'claimed', coalesce((select jsonb_agg(participant_id) from dine.members where plan_id = r.id), '[]'::jsonb));
end $$;

create or replace function public.plan_version(p_code text) returns integer language plpgsql security definer set search_path = '' as $$
declare r dine.plans := dine.live_plan(p_code);
begin return r.version; end $$;

-- Friend claims a guest from the list (or adds themselves). One device per guest.
create or replace function public.plan_join(p_code text, p_participant text, p_name text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r dine.plans := dine.live_plan(p_code); s jsonb := r.state; i integer; pid text := p_participant; k text := dine.new_secret();
  nm text := research.clean_text(p_name, 30); n integer;
begin
  perform dine.limit_hit('join:' || r.code, 30);
  if pid is null or pid = '' then
    -- "I'm not on the list": add a new guest (the organiser can remove them)
    if nm is null then raise exception 'name required' using errcode = '22023'; end if;
    n := jsonb_array_length(s -> 'group' -> 'participants');
    if n >= 12 then raise exception 'plan is full' using errcode = '22023'; end if;
    select 'p' || (coalesce(max(substr(p ->> 'id', 2)::integer), 0) + 1) into pid from jsonb_array_elements(s -> 'group' -> 'participants') p;
    s := jsonb_set(s, '{group,participants}', (s -> 'group' -> 'participants') || jsonb_build_array(jsonb_build_object('id', pid, 'name', nm, 'isOrganiser', false, 'joined', true, 'diet', 'any', 'vote', null, 'arrival', '20:00')));
    s := jsonb_set(s, '{draft,guests}', to_jsonb(n + 1));
  else
    i := dine.pidx(s, pid);
    if i is null then raise exception 'unknown guest' using errcode = '22023'; end if;
    if (s -> 'group' -> 'participants' -> i ->> 'isOrganiser')::boolean then raise exception 'that is the organiser' using errcode = '42501'; end if;
    if exists (select 1 from dine.members where plan_id = r.id and participant_id = pid) then raise exception 'already joined on another phone' using errcode = '23505'; end if;
    s := jsonb_set(s, array['group', 'participants', i::text, 'joined'], 'true'::jsonb);
    if nm is not null and coalesce((s -> 'group' -> 'participants' -> i ->> 'placeholder')::boolean, false) then
      s := jsonb_set(s, array['group', 'participants', i::text, 'name'], to_jsonb(nm));
      s := jsonb_set(s, array['group', 'participants', i::text, 'placeholder'], 'false'::jsonb);
    end if;
  end if;
  insert into dine.members (plan_id, participant_id, key_hash) values (r.id, pid, dine.hash(k));
  update dine.plans set state = s, version = version + 1, updated_at = now() where id = r.id;
  return jsonb_build_object('participant_id', pid, 'member_key', k, 'version', r.version + 1);
end $$;

-- What a friend may change. Everything else is the organiser's.
create or replace function public.plan_member_op(p_code text, p_participant text, p_key text, p_op jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r dine.plans := dine.live_plan(p_code); s jsonb := r.state; i integer; op text := p_op ->> 'type'; lid text; q integer; item text; mine integer; base text[];
begin
  perform dine.limit_hit('op:' || r.code || ':' || coalesce(p_participant, ''), 60);
  if not exists (select 1 from dine.members where plan_id = r.id and participant_id = p_participant and key_hash = dine.hash(coalesce(p_key, ''))) then
    raise exception 'not a member of this plan' using errcode = '42501';
  end if;
  i := dine.pidx(s, p_participant);
  if i is null then raise exception 'removed from this plan by the organiser' using errcode = '42501'; end if;
  base := array['group', 'participants', i::text];
  if op = 'vote' then
    if (p_op ->> 'restaurantId') !~ '^[a-z0-9_-]{1,20}$' then raise exception 'invalid restaurant' using errcode = '22023'; end if;
    s := jsonb_set(s, base || 'vote'::text, to_jsonb(p_op ->> 'restaurantId'));
  elsif op = 'prefs' then
    if p_op ? 'diet' then
      if (p_op ->> 'diet') not in ('any', 'veg', 'nonveg', 'jain', 'vegan') then raise exception 'invalid diet' using errcode = '22023'; end if;
      s := jsonb_set(s, base || 'diet'::text, to_jsonb(p_op ->> 'diet'));
    end if;
    if p_op ? 'arrival' then
      if (p_op ->> 'arrival') !~ '^[0-2][0-9]:[0-5][0-9]$' then raise exception 'invalid time' using errcode = '22023'; end if;
      s := jsonb_set(s, base || 'arrival'::text, to_jsonb(p_op ->> 'arrival'));
    end if;
  elsif op = 'propose' then
    item := p_op ->> 'itemId'; q := coalesce((p_op ->> 'qty')::integer, 1);
    if item !~ '^[a-z0-9_-]{1,30}$' or q < 1 or q > 10 then raise exception 'invalid dish' using errcode = '22023'; end if;
    select count(*) into mine from jsonb_array_elements(coalesce(s -> 'cart', '[]'::jsonb)) l where l ->> 'proposedBy' = p_participant and not coalesce((l ->> 'approved')::boolean, false);
    if mine >= 8 then raise exception 'too many pending proposals' using errcode = '22023'; end if;
    lid := 'fp-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10);
    s := jsonb_set(s, '{cart}', coalesce(s -> 'cart', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('id', lid, 'itemId', item, 'qty', q, 'choices', '{}'::jsonb,
      'note', coalesce(research.clean_text(p_op ->> 'note', 120), ''), 'assignee', 'shared', 'proposedBy', p_participant)));
    if s -> 'split' is null then s := jsonb_set(s, '{split}', '{"alloc":{},"allocQty":{}}'::jsonb); end if;
    s := jsonb_set(s, array['split', 'alloc', lid], jsonb_build_array(jsonb_build_object('qty', q, 'people', jsonb_build_array(p_participant))), true);
    s := jsonb_set(s, array['split', 'allocQty', lid], to_jsonb(q), true);
  elsif op = 'withdraw' then
    lid := p_op ->> 'lineId';
    s := jsonb_set(s, '{cart}', coalesce((select jsonb_agg(l) from jsonb_array_elements(s -> 'cart') l
      where not (l ->> 'id' = lid and l ->> 'proposedBy' = p_participant and not coalesce((l ->> 'approved')::boolean, false))), '[]'::jsonb));
  else
    raise exception 'unknown operation' using errcode = '22023';
  end if;
  update dine.plans set state = s, version = version + 1, updated_at = now() where id = r.id;
  return jsonb_build_object('ok', true, 'version', r.version + 1);
end $$;

revoke all on function public.plan_create(jsonb) from public, anon, authenticated;
revoke all on function public.plan_update(text, text, jsonb, integer) from public, anon, authenticated;
revoke all on function public.plan_get(text) from public, anon, authenticated;
revoke all on function public.plan_version(text) from public, anon, authenticated;
revoke all on function public.plan_join(text, text, text) from public, anon, authenticated;
revoke all on function public.plan_member_op(text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.plan_create(jsonb) to anon, authenticated;
grant execute on function public.plan_update(text, text, jsonb, integer) to anon, authenticated;
grant execute on function public.plan_get(text) to anon, authenticated;
grant execute on function public.plan_version(text) to anon, authenticated;
grant execute on function public.plan_join(text, text, text) to anon, authenticated;
grant execute on function public.plan_member_op(text, text, text, jsonb) to anon, authenticated;
revoke all on function dine.hash(text), dine.new_secret(), dine.limit_hit(text, integer), dine.pidx(jsonb, text), dine.live_plan(text) from public;

-- Housekeeping (run daily from the Supabase scheduler, or manually): delete expired plans.
create or replace function dine.purge_expired() returns integer language sql security definer set search_path = '' as $$
  with d as (delete from dine.plans where expires_at < now() returning 1) select count(*)::integer from d
$$;
revoke all on function dine.purge_expired() from public;
